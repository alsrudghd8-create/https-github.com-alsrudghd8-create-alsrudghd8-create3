import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Google GenAI lazily or with graceful fallback
let aiClient: GoogleGenAI | null = null;
function getAIClient(): GoogleGenAI | null {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
      aiClient = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
    }
  }
  return aiClient;
}

// Health check endpoint
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", service: "whale-encyclopedia-quiz" });
});

// Seed data for leaderboard
interface ServerLeaderboardItem {
  id: string;
  nickname: string;
  score: number;
  streak: number;
  quizCount: number;
  favoriteWhale: string;
  title: string;
  avatar: string;
  updatedAt: string;
}

let leaderboardDatabase: ServerLeaderboardItem[] = [
  {
    id: "user-seed-1",
    nickname: "푸른대양의수호자",
    score: 2850,
    streak: 15,
    quizCount: 24,
    favoriteWhale: "대왕고래",
    title: "대양의 수호자 (Ocean Guardian)",
    avatar: "🐋",
    updatedAt: "2026-08-13 18:30",
  },
  {
    id: "user-seed-2",
    nickname: "혹등고래음악가",
    score: 2420,
    streak: 12,
    quizCount: 20,
    favoriteWhale: "혹등고래",
    title: "수석 해양생물학자",
    avatar: "🐳",
    updatedAt: "2026-08-13 17:15",
  },
  {
    id: "user-seed-3",
    nickname: "심해3000m향유",
    score: 2150,
    streak: 10,
    quizCount: 18,
    favoriteWhale: "향유고래",
    title: "수석 해양생물학자",
    avatar: "🐙",
    updatedAt: "2026-08-13 16:40",
  },
  {
    id: "user-seed-4",
    nickname: "제주남방큰돌고래",
    score: 1890,
    streak: 9,
    quizCount: 16,
    favoriteWhale: "남방큰돌고래",
    title: "푸른 바다 탐험가",
    avatar: "🐬",
    updatedAt: "2026-08-13 15:20",
  },
  {
    id: "user-seed-5",
    nickname: "바다의카나리아벨루가",
    score: 1650,
    streak: 8,
    quizCount: 14,
    favoriteWhale: "벨루가",
    title: "푸른 바다 탐험가",
    avatar: "🧊",
    updatedAt: "2026-08-13 14:05",
  },
  {
    id: "user-seed-6",
    nickname: "울산귀신고래회귀선",
    score: 1420,
    streak: 6,
    quizCount: 12,
    favoriteWhale: "귀신고래",
    title: "푸른 바다 탐험가",
    avatar: "🌊",
    updatedAt: "2026-08-13 13:50",
  },
  {
    id: "user-seed-7",
    nickname: "범고래전술대원",
    score: 1210,
    streak: 5,
    quizCount: 10,
    favoriteWhale: "범고래",
    title: "대양의 수호자",
    avatar: "⚓",
    updatedAt: "2026-08-13 11:30",
  },
  {
    id: "user-seed-8",
    nickname: "바다견습탐험가",
    score: 850,
    streak: 4,
    quizCount: 8,
    favoriteWhale: "밍크고래",
    title: "바다 견습생",
    avatar: "🧭",
    updatedAt: "2026-08-13 09:15",
  },
];

// Leaderboard GET endpoint
app.get("/api/leaderboard", (req, res) => {
  const currentUserId = req.query.userId as string | undefined;

  // Sort by score desc, then streak desc
  const sorted = [...leaderboardDatabase].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.streak - a.streak;
  });

  const rankedList = sorted.map((item, index) => ({
    ...item,
    rank: index + 1,
    isCurrentUser: currentUserId ? item.id === currentUserId : false,
  }));

  // Find user's rank info
  let myRankInfo = null;
  if (currentUserId) {
    const foundIndex = rankedList.findIndex((item) => item.id === currentUserId);
    if (foundIndex !== -1) {
      myRankInfo = {
        ...rankedList[foundIndex],
        totalParticipants: rankedList.length,
        topPercent: Math.max(1, Math.round(((foundIndex + 1) / rankedList.length) * 100)),
      };
    }
  }

  res.json({
    leaderboard: rankedList,
    totalParticipants: rankedList.length,
    myRankInfo,
  });
});

// Leaderboard SUBMIT/UPDATE endpoint
app.post("/api/leaderboard/submit", (req, res) => {
  try {
    const { id, nickname, score, streak, quizCount, favoriteWhale, title, avatar } = req.body;

    if (!id || !nickname) {
      return res.status(400).json({ error: "아이디와 닉네임이 필요합니다." });
    }

    const existingIndex = leaderboardDatabase.findIndex((item) => item.id === id);
    const now = new Date();
    const formattedDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

    if (existingIndex !== -1) {
      leaderboardDatabase[existingIndex] = {
        ...leaderboardDatabase[existingIndex],
        nickname: nickname || leaderboardDatabase[existingIndex].nickname,
        score: Math.max(score ?? 0, leaderboardDatabase[existingIndex].score),
        streak: Math.max(streak ?? 0, leaderboardDatabase[existingIndex].streak),
        quizCount: Math.max(quizCount ?? 1, leaderboardDatabase[existingIndex].quizCount),
        favoriteWhale: favoriteWhale || leaderboardDatabase[existingIndex].favoriteWhale,
        title: title || leaderboardDatabase[existingIndex].title,
        avatar: avatar || leaderboardDatabase[existingIndex].avatar,
        updatedAt: formattedDate,
      };
    } else {
      leaderboardDatabase.push({
        id,
        nickname: nickname.trim() || "바다탐험가",
        score: score ?? 0,
        streak: streak ?? 0,
        quizCount: quizCount ?? 1,
        favoriteWhale: favoriteWhale || "혹등고래",
        title: title || "바다 견습생",
        avatar: avatar || "🐋",
        updatedAt: formattedDate,
      });
    }

    // Sort to determine rank
    const sorted = [...leaderboardDatabase].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.streak - a.streak;
    });

    const userRank = sorted.findIndex((item) => item.id === id) + 1;
    const topPercent = Math.max(1, Math.round((userRank / sorted.length) * 100));

    res.json({
      success: true,
      rank: userRank,
      totalParticipants: sorted.length,
      topPercent,
    });
  } catch (error) {
    console.error("Leaderboard submit error:", error);
    res.status(500).json({ error: "랭킹 등록 중 오류가 발생했습니다." });
  }
});

// AI Whale Doctor / Marine Biologist Q&A
app.post("/api/whale/ask", async (req, res) => {
  try {
    const { question, whaleName } = req.body;

    if (!question || typeof question !== "string") {
      return res.status(400).json({ error: "질문을 입력해주세요." });
    }

    const ai = getAIClient();
    if (!ai) {
      // Fallback helpful response if API key is not configured
      return res.json({
        answer: `고래 박사의 기본 응답: "${question}"에 대한 훌륭한 질문입니다! 고래는 허파로 숨을 쉬는 포유류로, 체온을 유지하기 위해 두꺼운 피하지방을 가지고 있으며 지능과 감정이 매우 풍부한 신비로운 동물입니다. (Gemini API 연결 시 더욱 상세하고 맞춤화된 전문 답변이 제공됩니다.)`,
        funFact: "고래는 잠을 잘 때 뇌의 반쪽만 잠들게 하여 숨을 쉬기 위해 물 위로 올라올 수 있습니다!",
        source: "whale-fallback",
      });
    }

    const prompt = `당신은 세계 최고의 친절하고 박학다식한 해양생물학자이자 '고래 전문 박사'입니다.
한국어로 초등학생부터 성인까지 누구나 쉽고 재미있고 깊이 있게 이해할 수 있도록 친절하고 신비로운 어조로 답변해 주세요.
${whaleName ? `사용자가 특별히 관심을 갖고 있는 고래: [${whaleName}]` : ""}

사용자 질문: "${question}"

응답은 다음 JSON 형식으로 출력해주세요:
{
  "answer": "핵심 질문에 대한 친절하고 흥미로운 설명 (2~4문단, 마크다운 형식 가능, 이모지와 명확한 단락 구분)",
  "funFact": "이 주제와 관련된 고래의 놀라운 비하인드 스토리나 흥미로운 팩트 1가지",
  "relatedWhales": ["관련된 대표 고래 이름 1~3개"],
  "quizTip": "이 지식과 연결해서 기억하면 좋을 꿀팁 한 줄"
}`;

    const response = await ai.models.generateContent({
      model: "gemini-3.7-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            answer: { type: Type.STRING },
            funFact: { type: Type.STRING },
            relatedWhales: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            quizTip: { type: Type.STRING },
          },
          required: ["answer", "funFact", "relatedWhales", "quizTip"],
        },
      },
    });

    const text = response.text || "{}";
    const data = JSON.parse(text);
    return res.json(data);
  } catch (error) {
    console.error("AI Ask error:", error);
    return res.status(500).json({
      error: "고래 박사에게 질문하는 도중 문제가 발생했습니다.",
      details: error instanceof Error ? error.message : String(error),
    });
  }
});

// AI Custom Quiz Generator
app.post("/api/whale/generate-quiz", async (req, res) => {
  try {
    const { category, difficulty = "중급", count = 3 } = req.body;

    const ai = getAIClient();
    if (!ai) {
      return res.json({
        questions: [
          {
            id: `ai-gen-${Date.now()}-1`,
            category: "생태",
            difficulty: "중급",
            question: "대왕고래의 혀 무게는 대략 어떤 동물 하나의 무게와 비슷할까요?",
            options: ["북극곰", "아프리카코끼리", "호랑이", "하마"],
            correctAnswerIndex: 1,
            explanation: "대왕고래의 혀 하나의 무게는 약 3~4톤으로 다 자란 성체 코끼리 한 마리의 무게와 맞먹습니다!",
            funFact: "대왕고래의 심장은 소형 자동차 크기이며 심장 소리는 3km 밖에서도 감지될 수 있습니다.",
          },
          {
            id: `ai-gen-${Date.now()}-2`,
            category: "특징",
            difficulty: "중급",
            question: "고래가 물 밖으로 뿜어내는 '분수'의 정체는 무엇일까요?",
            options: ["입으로 마신 바닷물", "폐 속에 고여 있던 따뜻한 공기와 응축된 수증기", "위장에서 역류한 소화액", "아가미로 거른 물"],
            correctAnswerIndex: 1,
            explanation: "고래는 물을 뿜는 것이 아니라, 숨을 참았다가 내뿜을 때 폐 속의 따뜻한 공기가 바깥의 찬 공기와 만나 수증기로 응축되어 하얗게 보이는 것입니다.",
            funFact: "대왕고래의 분수는 무려 9~12m 높이까지 솟아오릅니다!",
          }
        ]
      });
    }

    const prompt = `고래(Whale)에 관한 독창적이고 유익한 한국어 퀴즈를 ${count}개 생성해 주세요.
분야: ${category || "고래의 생태, 사냥, 초음파, 수면, 진화, 크기 등 다양함"}
난이도: ${difficulty} (초급, 중급, 고급 중 하나)

각 문제는 명확한 정답 1개와 매력적인 오답 3개(총 4지선다), 그리고 자세하고 신기한 해설과 흥미로운 상식 팩트를 포함해야 합니다.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.7-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  category: { type: Type.STRING },
                  difficulty: { type: Type.STRING },
                  question: { type: Type.STRING },
                  options: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  correctAnswerIndex: { type: Type.INTEGER },
                  explanation: { type: Type.STRING },
                  funFact: { type: Type.STRING },
                },
                required: ["category", "difficulty", "question", "options", "correctAnswerIndex", "explanation", "funFact"],
              },
            },
          },
          required: ["questions"],
        },
      },
    });

    const text = response.text || "{}";
    const data = JSON.parse(text);
    const questionsWithIds = (data.questions || []).map((q: any, idx: number) => ({
      ...q,
      id: `ai-quiz-${Date.now()}-${idx}`,
    }));

    return res.json({ questions: questionsWithIds });
  } catch (error) {
    console.error("AI Quiz Generator error:", error);
    return res.status(500).json({
      error: "AI 퀴즈 생성 도중 오류가 발생했습니다.",
      details: error instanceof Error ? error.message : String(error),
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`🐳 Whale Encyclopedia & Quiz Server running on http://localhost:${PORT}`);
  });
}

startServer();
