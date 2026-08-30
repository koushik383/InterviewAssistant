/**
 * AI Service for Interview Assistant
 * Handles AI-powered question generation, answer scoring, and summary generation
 */

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:5000';

/**
 * Mock questions for fallback when AI API is not available
 */
export const getMockQuestions = () => [
  {
    question: 'What is the difference between var, let, and const in JavaScript?',
    difficulty: 'easy',
    timeLimit: 20,
  },
  {
    question: 'Explain the concept of closures in JavaScript with an example.',
    difficulty: 'easy',
    timeLimit: 20,
  },
  {
    question: 'What are React Hooks and why were they introduced? Explain useState and useEffect.',
    difficulty: 'medium',
    timeLimit: 60,
  },
  {
    question: 'Explain the difference between SQL and NoSQL databases. When would you use each?',
    difficulty: 'medium',
    timeLimit: 60,
  },
  {
    question: 'Design a RESTful API for a blog application. Include endpoints for posts, comments, and user authentication.',
    difficulty: 'hard',
    timeLimit: 120,
  },
  {
    question: 'Explain how you would optimize the performance of a React application. Discuss at least 5 different techniques.',
    difficulty: 'hard',
    timeLimit: 120,
  },
];

/**
 * Generate interview questions using AI
 */
export const generateInterviewQuestions = async (candidateProfile) => {
  if (!BACKEND_URL) {
    console.warn('No AI API key configured, using mock questions');
    return {
      success: true,
      questions: getMockQuestions(),
    };
  }

  try {
    const response = await fetch(`${BACKEND_URL}/api/generateQuestions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messages: [
          {
            role: 'system',
            content: 'You are an expert technical interviewer for Full Stack Developer positions. Generate specific, practical interview questions.'
          },
          {
            role: 'user',
            content: `Candidate Name: ${candidateProfile.name}. Generate 6 interview questions (2 Easy, 2 Medium, 2 Hard). 
            Easy: Fundamental JS/CSS/HTML (20s). 
            Medium: React/Node practical logic (60s). 
            Hard: Architecture/Security/Performance (120s). 
            
            Return ONLY a valid JSON array matching this structure:
            [{"question": "text", "difficulty": "easy/medium/hard", "timeLimit": 20/60/120}]`
          },
        ],
        temperature: 0.7,
      }),
    });

    if (!response.ok) {
      throw new Error('AI API request failed');
    }

    const data = await response.json();
    const content = data.choices[0].message.content;

    // Parse JSON from response
    const jsonMatch = content.match(/\[[\s\S]*\]/);
    if (jsonMatch) {
      const questions = JSON.parse(jsonMatch[0]);
      return {
        success: true,
        questions: questions,
      };
    }

    return { success: false, questions: getMockQuestions() };
  } catch (error) {
    console.error('Error generating questions:', error);
    return { success: false, questions: getMockQuestions() };
  }
};

/**
 * Score an answer using AI
 */
export const scoreAnswer = async (question, answer, difficulty) => {
  if (!BACKEND_URL) {
    return { success: true, score: getMockScore(answer, difficulty) };
  }

  try {
    const response = await fetch(`${BACKEND_URL}/api/scoreAnswer`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messages: [
          {
            role: 'system',
            content: 'You are an objective technical evaluator. Provide a numeric score based on accuracy and depth.'
          },
          {
            role: 'user',
            content: `Question: ${question}\nDifficulty: ${difficulty}\nAnswer: ${answer}\n\nRate 0-100. Consider technical accuracy, completeness, and clarity. Return ONLY the number.`
          },
        ],
        temperature: 0.3,
      }),
    });

    if (!response.ok) throw new Error('API failed');

    const data = await response.json();
    const scoreText = data.choices[0].message.content.trim();
    // More robust regex to match numbers even if wrapped in text or fractions
    const scoreMatch = scoreText.match(/(\d+)(?:\/\d+)?/);
    const score = parseInt(scoreMatch ? scoreMatch[1] : '0');

    return {
      success: true,
      score: Math.min(100, Math.max(0, score)),
    };
  } catch (error) {
    console.error('Error scoring:', error);
    return { success: false, score: getMockScore(answer, difficulty) };
  }
};

/**
 * Generate a summary of the interview
 */
export const generateSummary = async (candidateProfile, answers, scores) => {
  if (!BACKEND_URL) {
    return { success: true, summary: getMockSummary(scores) };
  }

  try {
    const avgScore = scores.reduce((a, b) => a + b, 0) / scores.length;

    const response = await fetch(`${BACKEND_URL}/api/generateSummary`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messages: [
          {
            role: 'system',
            content: 'Generate a professional summary for a technical interview.'
          },
          {
            role: 'user',
            content: `Candidate: ${candidateProfile.name}\nAvg Score: ${avgScore.toFixed(1)}\nScores: ${scores.join(', ')}\n\nProvide a 2-sentence summary of strengths and areas for growth.`
          },
        ],
        temperature: 0.5,
      }),
    });

    if (!response.ok) throw new Error('API failed');

    const data = await response.json();
    const summary = data.choices[0].message.content.trim();

    return {
      success: true,
      summary: summary,
    };
  } catch (error) {
    console.error('Error generating summary:', error);
    return { success: false, summary: getMockSummary(scores) };
  }
};

/**
 * Mock scoring logic when AI is not available
 */
const getMockScore = (answer, difficulty) => {
  if (!answer || answer.trim().length === 0) {
    return 0;
  }

  const wordCount = answer.trim().split(/\s+/).length;
  let baseScore = 0;

  // Score based on word count and difficulty
  if (difficulty === 'easy') {
    if (wordCount >= 30) baseScore = 80;
    else if (wordCount >= 15) baseScore = 60;
    else if (wordCount >= 5) baseScore = 40;
    else baseScore = 20;
  } else if (difficulty === 'medium') {
    if (wordCount >= 50) baseScore = 75;
    else if (wordCount >= 30) baseScore = 55;
    else if (wordCount >= 15) baseScore = 35;
    else baseScore = 20;
  } else {
    if (wordCount >= 100) baseScore = 70;
    else if (wordCount >= 50) baseScore = 50;
    else if (wordCount >= 25) baseScore = 30;
    else baseScore = 15;
  }

  // Add randomness for variety
  const variance = Math.floor(Math.random() * 10) - 5;
  return Math.min(100, Math.max(0, baseScore + variance));
};

/**
 * Mock summary generation when AI is not available
 */
const getMockSummary = (scores) => {
  const avgScore = scores.reduce((a, b) => a + b, 0) / scores.length;

  if (avgScore >= 70) {
    return 'Excellent performance demonstrated strong technical knowledge across all difficulty levels. The candidate showed good problem-solving skills and clear communication. Recommended for next round.';
  } else if (avgScore >= 50) {
    return 'Good overall performance with solid understanding of fundamental concepts. Some areas need improvement, particularly in complex problem-solving. Consider for next round with additional technical assessment.';
  } else {
    return 'The candidate showed basic understanding but struggled with more complex questions. Further technical training recommended before advancing. Areas of improvement include depth of knowledge and practical application.';
  }
};

const aiService = {
  generateInterviewQuestions,
  scoreAnswer,
  generateSummary,
  getMockQuestions,
};

export default aiService;