import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import axios from "axios";
import { z } from "zod";

// 👉 ADD THESE 2 IMPORTS
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();
console.log("GEMINI_API_KEY loaded:", Boolean(process.env.GEMINI_API_KEY));
const app = express();
app.use(express.json({ limit: "1mb" }));
app.use(cors());

// 👉 REQUIRED FOR ES MODULES (__dirname FIX)
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 👉 SERVE STATIC FILES (public/tester.html)
app.use(express.static(path.join(__dirname, "public")));

// 👉 ROOT ROUTE → OPEN UI
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "tester.html"));
});

const OFFICIAL_EMAIL =
  process.env.OFFICIAL_EMAIL || "deepanshi1728.be23@chitkara.edu.in";
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";
const PORT = process.env.PORT || 3000;

// ---------- helpers ----------
function ok(data) {
  return { is_success: true, official_email: OFFICIAL_EMAIL, data };
}
function err(message) {
  return { is_success: false, official_email: OFFICIAL_EMAIL, message };
}

function isPrime(n) {
  if (n < 2) return false;
  if (n === 2 || n === 3) return true;
  if (n % 2 === 0) return false;
  const r = Math.floor(Math.sqrt(n));
  for (let i = 3; i <= r; i += 2) if (n % i === 0) return false;
  return true;
}

function fibonacciSeries(n) {
  if (n <= 0) return [];
  if (n === 1) return [0];
  const seq = [0, 1];
  while (seq.length < n)
    seq.push(seq[seq.length - 1] + seq[seq.length - 2]);
  return seq;
}

function gcd(a, b) {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b !== 0) [a, b] = [b, a % b];
  return a;
}

function gcdList(arr) {
  return arr.reduce((acc, x) => gcd(acc, x));
}

function lcmTwo(a, b) {
  if (a === 0 || b === 0) return 0;
  return Math.abs((a / gcd(a, b)) * b);
}

function lcmList(arr) {
  return arr.reduce((acc, x) => lcmTwo(acc, x));
}

function singleWord(text) {
  const match = String(text || "")
    .trim()
    .match(/[A-Za-z0-9]+/);
  return match ? match[0] : "";
}

// ---------- validation ----------
const bodySchema = z
  .object({
    fibonacci: z.number().int().nonnegative().max(10000).optional(),
    prime: z.array(z.number().int()).min(1).optional(),
    lcm: z.array(z.number().int()).min(1).optional(),
    hcf: z.array(z.number().int()).min(1).optional(),
    AI: z.string().min(1).max(2000).optional(),
  })
  .strict()
  .superRefine((obj, ctx) => {
    const keys = ["fibonacci", "prime", "lcm", "hcf", "AI"];
    const provided = keys.filter((k) => obj[k] !== undefined);
    if (provided.length !== 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "Request must contain exactly one of: fibonacci, prime, lcm, hcf, AI",
      });
    }
  });

// ---------- routes ----------
app.get("/health", (req, res) => {
  res.status(200).json({
    is_success: true,
    official_email: OFFICIAL_EMAIL,
  });
});

// OPTIONAL (nice UX)
app.get("/bfhl", (req, res) => {
  res.status(405).json({
    is_success: false,
    official_email: OFFICIAL_EMAIL,
    message: "Method Not Allowed. Use POST /bfhl",
  });
});

app.post("/bfhl", async (req, res) => {
  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) {
    return res
      .status(422)
      .json(err(parsed.error.issues[0]?.message || "Validation error"));
  }

  const body = parsed.data;

  try {
    if (body.fibonacci !== undefined)
      return res.status(200).json(ok(fibonacciSeries(body.fibonacci)));

    if (body.prime !== undefined)
      return res.status(200).json(ok(body.prime.filter(isPrime)));

    if (body.lcm !== undefined)
      return res.status(200).json(ok(lcmList(body.lcm)));

    if (body.hcf !== undefined)
      return res.status(200).json(ok(gcdList(body.hcf)));

    if (body.AI !== undefined) {
      if (!GEMINI_API_KEY)
        return res
          .status(500)
          .json(err("AI mode not configured: missing GEMINI_API_KEY"));

      const geminiRes = await axios.post(
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
  {
    contents: [
      {
        role: "user",
        parts: [
          { text: `Answer in ONE WORD only.\nQuestion: ${body.AI}` }
        ],
      },
    ],
  },
  {
    params: { key: GEMINI_API_KEY },
    headers: { "Content-Type": "application/json" },
    timeout: 12000,
  }
);


      const text =
        geminiRes?.data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";

      const ans = singleWord(text);
      return res.status(200).json(ok(ans));
    }

    return res.status(400).json(err("Invalid request"));
  }catch (e) {
  // Show real Gemini error (super important for debugging)
  const details = e?.response?.data || e?.message || "Unknown error";
  console.log("GEMINI ERROR:", details);

  // If AI failed, return 502 (provider error)
  if (body.AI !== undefined) {
    return res.status(502).json(err("AI provider error"));
  }

  return res.status(500).json(err("Internal server error"));
  }
});

// invalid JSON handler
app.use((error, req, res, next) => {
  if (error instanceof SyntaxError && "body" in error) {
    return res.status(400).json(err("Invalid JSON body"));
  }
  next();
});

app.listen(PORT, () => {
  console.log(`API running on http://localhost:${PORT}`);
});
