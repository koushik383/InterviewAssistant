import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Card, Button, Input, Progress, message, Modal, Spin } from 'antd';
import { SendOutlined, PauseOutlined, PlayCircleOutlined, CameraOutlined } from '@ant-design/icons';
import * as faceapi from 'face-api.js';
import { useDispatch, useSelector } from 'react-redux';
import {
  initializeInterview,
  submitAnswer,
  moveToNextQuestion,
  setTimer,
  completeInterview,
  pauseInterview,
  resumeInterview,
} from '../../store/slices/interviewSlice';
import { generateInterviewQuestions, scoreAnswer, generateSummary, getMockQuestions } from '../../services/aiService';
import './InterviewChat.css';

const InterviewChat = ({ candidateProfile, onInterviewComplete }) => {
  const dispatch = useDispatch();
  const interview = useSelector((state) => state.interview);
  const [answer, setAnswer] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPauseModal, setShowPauseModal] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const chatEndRef = useRef(null);

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const detectionIntervalRef = useRef(null);
  const warningCountRef = useRef(0);
  const lastWarningTimeRef = useRef(0);

  // Initialize camera and face-api
  const startCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 320, height: 240, facingMode: 'user' },
        audio: false
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        streamRef.current = stream;
        setCameraActive(true);
      }
    } catch (error) {
      console.error('Camera access error during interview:', error);
      message.error('Camera disconnected. Please ensure your camera is working.');
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (detectionIntervalRef.current) {
      clearInterval(detectionIntervalRef.current);
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
    }
    setCameraActive(false);
  }, []);

  const startFaceTracking = useCallback(() => {
    if (!videoRef.current) return;

    detectionIntervalRef.current = setInterval(async () => {
      if (!videoRef.current || videoRef.current.paused || interview.isPaused) return;

      try {
        const detection = await faceapi.detectSingleFace(
          videoRef.current,
          new faceapi.TinyFaceDetectorOptions()
        );

        const now = Date.now();
        if (!detection) {
          warningCountRef.current += 1;
          // Trigger warning if face is not detected for a few cycles and throttle warnings
          if (warningCountRef.current > 3 && (now - lastWarningTimeRef.current > 5000)) {
            message.warning('Please face the camera directly. Face not detected.', 3);
            lastWarningTimeRef.current = now;
          }
        } else {
          warningCountRef.current = 0; // Reset warning count if face is found
        }
      } catch (error) {
        console.error('Face tracking error:', error);
      }
    }, 1000);
  }, [interview.isPaused]);

  useEffect(() => {
    if (cameraActive) {
      startFaceTracking();
    }
    return () => {
      if (detectionIntervalRef.current) clearInterval(detectionIntervalRef.current);
    };
  }, [cameraActive, startFaceTracking]);

  // Initialize interview on mount
  useEffect(() => {
    const initializeInterviewQuestions = async () => {
      setLoading(true);
      try {
        // Start camera as soon as interview initializes
        await startCamera();

        // Try to use AI API, fallback to mock questions
        const result = await generateInterviewQuestions(candidateProfile);
        const questions = result.success ? result.questions : getMockQuestions();
        dispatch(initializeInterview(questions));
      } catch (error) {
        console.error('Error initializing interview:', error);
        dispatch(initializeInterview(getMockQuestions()));
      } finally {
        setLoading(false);
      }
    };

    if (!interview.isInterviewStarted) {
      initializeInterviewQuestions();
    }

    return () => stopCamera();
  }, [candidateProfile, dispatch, interview.isInterviewStarted, startCamera, stopCamera]);

  const finalizeInterview = useCallback(async () => {
    try {
      stopCamera();
      const totalScore = interview.scores.reduce((a, b) => a + b, 0) / interview.scores.length;
      const summaryResult = await generateSummary(candidateProfile, interview.answers, interview.scores);
      const summary = summaryResult.success ? summaryResult.summary : 'Interview completed.';

      dispatch(completeInterview());
      onInterviewComplete({
        score: Math.round(totalScore),
        summary: summary,
      });
    } catch (error) {
      message.error('Error finalizing interview');
    }
  }, [candidateProfile, dispatch, interview.answers, interview.scores, onInterviewComplete, stopCamera]);

  const submitAnswerToAI = useCallback(async (userAnswer) => {
    setLoading(true);
    try {
      const currentQ = interview.questions[interview.currentQuestion];
      const scoreResult = await scoreAnswer(currentQ.question, userAnswer, currentQ.difficulty);
      let score = 0;
      if (userAnswer && userAnswer.trim().length > 0) {
        const raw = Number(scoreResult.score);
        score = Math.max(0, Math.min(100, isNaN(raw) ? 0 : raw));
      }

      dispatch(
        submitAnswer({
          questionIndex: interview.currentQuestion,
          answer: userAnswer,
          score: score,
        })
      );

      setAnswer('');

      if (interview.currentQuestion + 1 < interview.questions.length) {
        dispatch(moveToNextQuestion());
      } else {
        await finalizeInterview();
      }
    } catch (error) {
      message.error('Error submitting answer');
    } finally {
      setLoading(false);
    }
  }, [dispatch, finalizeInterview, interview.currentQuestion, interview.questions]);

  // Timer effect
  useEffect(() => {
    if (!interview.isInterviewStarted || interview.isPaused || interview.isInterviewCompleted) {
      return;
    }

    const autoSubmit = async () => {
      if (interview.currentQuestion < interview.questions.length) {
        await submitAnswerToAI(answer || '[No answer provided]');
      }
    };

    const timer = setInterval(() => {
      dispatch(setTimer(interview.currentTimer - 1));

      if (interview.currentTimer - 1 <= 0) {
        autoSubmit();
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [answer, dispatch, interview.currentQuestion, interview.currentTimer, interview.isInterviewCompleted, interview.isInterviewStarted, interview.isPaused, interview.questions.length, submitAnswerToAI]);

  // Scroll to bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [interview.currentQuestion]);

  const handleSubmitAnswer = () => {
    if (!answer.trim()) {
      message.warning('Please provide an answer');
      return;
    }
    submitAnswerToAI(answer);
  };

  const handlePause = () => {
    dispatch(pauseInterview());
    setShowPauseModal(true);
  };

  const handleResume = () => {
    setShowPauseModal(false);
    dispatch(resumeInterview());
  };

  if (loading && interview.questions.length === 0) {
    return <Spin size="large" tip="Initializing interview and camera..." />;
  }

  if (interview.isInterviewCompleted) {
    return null;
  }

  const currentQuestion = interview.questions[interview.currentQuestion];
  const progress = ((interview.currentQuestion + 1) / interview.questions.length) * 100;

  return (
    <div className="interview-chat-container">
      <Card className="interview-card">
        <div className="interview-header">
          <div className="progress-section">
            <span>Question {interview.currentQuestion + 1} of {interview.questions.length}</span>
            <Progress percent={progress} status={interview.currentTimer <= 10 ? 'exception' : 'active'} />
          </div>

          <div className="camera-mini-preview">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className={cameraActive ? 'active' : ''}
            />
            {!cameraActive && <div className="camera-placeholder"><CameraOutlined /></div>}
          </div>

          <div className="timer-section">
            <span className={`timer ${interview.currentTimer <= 10 ? 'warning' : ''}`}>
              {interview.currentTimer}s
            </span>
            <Button
              icon={interview.isPaused ? <PlayCircleOutlined /> : <PauseOutlined />}
              onClick={handlePause}
              danger={!interview.isPaused}
            >
              {interview.isPaused ? 'Resume' : 'Pause'}
            </Button>
          </div>
        </div>

        <div className="question-section">
          <h3>Question {interview.currentQuestion + 1}</h3>
          <p className="question-text">{currentQuestion?.question}</p>
          <span className={`difficulty ${currentQuestion?.difficulty}`}>
            {currentQuestion?.difficulty.toUpperCase()}
          </span>
        </div>

        <div className="chat-messages">
          <div className="message bot-message">
            <p>{currentQuestion?.question}</p>
          </div>
          {interview.answers[interview.currentQuestion] && (
            <div className="message user-message">
              <p>{interview.answers[interview.currentQuestion]}</p>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        <div className="answer-input-section">
          <Input.TextArea
            rows={4}
            placeholder="Type your answer here..."
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            disabled={interview.isPaused || loading}
          />
          <Button
            type="primary"
            icon={<SendOutlined />}
            onClick={handleSubmitAnswer}
            loading={loading}
            disabled={interview.isPaused}
            block
            size="large"
          >
            Submit Answer
          </Button>
        </div>
      </Card>

      <Modal
        title="Interview Paused"
        open={showPauseModal}
        onOk={handleResume}
        onCancel={handleResume}
        okText="Resume"
        cancelButtonProps={{ style: { display: 'none' } }}
      >
        <p>Your interview has been paused. Click "Resume" to continue.</p>
      </Modal>
    </div>
  );
};

export default InterviewChat;
