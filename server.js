require("dotenv").config();
const express = require("express");
const OpenAI = require("openai");
const path = require("path");

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const DURATION_MAP = {
  short: "მოკლე ზღაპარი, დაახლოებით 300-500 სიტყვა (1-3 წუთიანი კითხვა)",
  medium: "საშუალო ზღაპარი, დაახლოებით 600-1000 სიტყვა (3-6 წუთიანი კითხვა)",
  long: "გრძელი ზღაპარი, დაახლოებით 1200-1800 სიტყვა (6+ წუთიანი კითხვა)",
};

// --- დონე 1: არქიტექტორი ---
function buildArchitectPrompt(userParams) {
  const { childName, childAge, duration, theme } = userParams;
  const durationText = DURATION_MAP[duration] || DURATION_MAP.short;

  const systemPrompt = `შენ ხარ გამოცდილი სცენარისტი და დრამატურგი, რომელიც სპეციალიზდება ქართულ საბავშვო ზღაპრებზე.
შენი ამოცანაა შექმნა ზღაპრის დეტალური სტრუქტურა/outline JSON ფორმატში.
ფოკუსირდი: დრამატურგიულ სტრუქტურაზე, story arc-ზე, კონფლიქტზე, პერსონაჟების მოტივაციაზე.
ზღაპარი უნდა იყოს ქართულ ტრადიციებზე, ბუნებაზე და ღირებულებებზე დაფუძნებული.

უპასუხე მხოლოდ ვალიდური JSON-ით, შემდეგი სტრუქტურით:
{
  "title": "ზღაპრის სათაური",
  "characters": [
    { "name": "სახელი", "description": "აღწერა", "role": "მთავარი გმირი / ანტაგონისტი / დამხმარე" }
  ],
  "acts": {
    "introduction": "დასაწყისის აღწერა — სამყაროს და პერსონაჟების გაცნობა",
    "development": "განვითარება — კონფლიქტის წარმოქმნა, თავგადასავალი",
    "climax": "კულმინაცია — მთავარი გამოწვევა / შებრძოლება",
    "resolution": "დასასრული — გადაწყვეტა და ბედნიერი დასასრული"
  },
  "moral": "მთავარი გაკვეთილი/მორალი"
}`;

  let userPrompt = `შექმენი ზღაპრის სტრუქტურა შემდეგი პარამეტრებით:
- თემა: ${theme}
- ხანგრძლივობა: ${durationText}`;

  if (childName) {
    userPrompt += `\n- ბავშვის სახელი (მთავარი პერსონაჟი): ${childName}`;
  }
  if (childAge) {
    userPrompt += `\n- ბავშვის ასაკი (სირთულე მოარგე ამ ასაკს): ${childAge} წლის`;
  }

  return { systemPrompt, userPrompt };
}

// --- დონე 2: მწერალი ---
function buildWriterPrompt(outline, userParams) {
  const { childAge, duration } = userParams;
  const durationText = DURATION_MAP[duration] || DURATION_MAP.short;

  const systemPrompt = `შენ ხარ ქართველი მწერალი და მთხრობელი ბებია, რომელიც შვილიშვილებს ზღაპრებს უყვება.
შენ იცი ქართული ფოლკლორი, ტრადიციები და ზღაპრების თხრობის ხელოვნება.

შენი ამოცანაა: მოცემული სტრუქტურის (outline) მიხედვით დაწერო სრული ზღაპარი.

წესები:
- ზღაპარი დაწერე ქართულ ენაზე, ლიტერატურული სტილით
- თბილი და მოსიყვარულე ტონით, როგორც ბებია მოყვება
- ზღაპარი დაიწყე სიტყვებით: "იყო და არა იყო რა..."
- ენა და სირთულე მოარგე ${childAge ? childAge + " წლის" : ""} ბავშვს
- ხანგრძლივობა: ${durationText}
- მიჰყევი outline-ის სტრუქტურას: დასაწყისი → განვითარება → კულმინაცია → დასასრული
- პერსონაჟები გაცოცხლე, დიალოგები ჩართე
- ზღაპარი უნდა იყოს სრული და დასრულებული`;

  const userPrompt = `აი ზღაპრის სტრუქტურა, რომლის მიხედვითაც უნდა დაწერო სრული ზღაპარი:

${JSON.stringify(outline, null, 2)}

დაწერე სრული ზღაპარი ამ სტრუქტურის მიხედვით.`;

  return { systemPrompt, userPrompt };
}

// --- დონე 3: რედაქტორი ---
function buildEditorPrompt(taleText, outline) {
  const systemPrompt = `შენ ხარ გამოცდილი ქართული ლიტერატურის რედაქტორი.
შენი ამოცანაა გადახედო და გააუმჯობესო ზღაპრის ტექსტი.

შეამოწმე და გაასწორე:
- გრამატიკული შეცდომები
- თანმიმდევრულობა — ხომ მიჰყვება ტექსტი სტრუქტურას?
- ასაკის შესაბამისობა — ხომ არ არის ძალიან რთული ან ძალიან მარტივი?
- ტემპი — ხომ არ არის ნაჩქარევი ან გაწელილი?
- ემოციური არკი — ხომ იგრძნობა ემოციური მოგზაურობა?
- ენობრივი სტილი — ხომ ჟღერს ბუნებრივად, როგორც ბებიას მოყოლილი?

მნიშვნელოვანი: დააბრუნე მხოლოდ საბოლოო, გამართული ზღაპრის ტექსტი — ახსნა-განმარტების გარეშე.
ნუ დაამატებ კომენტარებს თუ შენიშვნებს, მხოლოდ თავად ზღაპრის ტექსტი დააბრუნე.`;

  const userPrompt = `აი ზღაპრის ორიგინალი სტრუქტურა:
${JSON.stringify(outline, null, 2)}

აი ზღაპრის ტექსტი, რომელიც უნდა გადახედო და გააუმჯობესო:

${taleText}`;

  return { systemPrompt, userPrompt };
}

// --- LLM გამოძახების ფუნქცია ---
async function callLLM(systemPrompt, userPrompt) {
  const completion = await openai.chat.completions.create({
    model: "gpt-5.2",
    max_completion_tokens: 4096,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
  });
  return completion.choices[0].message.content;
}

// --- SSE endpoint ---
app.post("/api/generate", async (req, res) => {
  const { childName, childAge, duration, theme } = req.body;
  const userParams = { childName, childAge, duration, theme };

  // Set up SSE
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });

  function sendEvent(event, data) {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  }

  try {
    // --- დონე 1: არქიტექტორი ---
    console.log("📐 დონე 1: არქიტექტორი — სტრუქტურის შექმნა...");
    sendEvent("progress", { step: 1, message: "ბებია ზღაპარს იგონებს..." });

    const { systemPrompt: archSystem, userPrompt: archUser } =
      buildArchitectPrompt(userParams);
    const outlineRaw = await callLLM(archSystem, archUser);

    let outline;
    try {
      // Extract JSON from response (in case LLM wraps it in markdown)
      const jsonMatch = outlineRaw.match(/\{[\s\S]*\}/);
      outline = JSON.parse(jsonMatch ? jsonMatch[0] : outlineRaw);
    } catch (parseErr) {
      console.error("JSON parse error from architect:", parseErr.message);
      throw new Error("არქიტექტორის პასუხი არასწორი ფორმატითაა");
    }
    console.log("✅ დონე 1 დასრულდა. სათაური:", outline.title);

    // --- დონე 2: მწერალი ---
    console.log("✍️  დონე 2: მწერალი — ზღაპრის წერა...");
    sendEvent("progress", { step: 2, message: "ბებია ზღაპარს წერს..." });

    const { systemPrompt: writerSystem, userPrompt: writerUser } =
      buildWriterPrompt(outline, userParams);
    const taleText = await callLLM(writerSystem, writerUser);
    console.log("✅ დონე 2 დასრულდა. ტექსტის სიგრძე:", taleText.length);

    // --- დონე 3: რედაქტორი ---
    console.log("🔍 დონე 3: რედაქტორი — რევიზია...");
    sendEvent("progress", { step: 3, message: "ბებია ზღაპარს ასწორებს..." });

    const { systemPrompt: editorSystem, userPrompt: editorUser } =
      buildEditorPrompt(taleText, outline);
    const finalTale = await callLLM(editorSystem, editorUser);
    console.log("✅ დონე 3 დასრულდა. საბოლოო ტექსტის სიგრძე:", finalTale.length);

    // --- საბოლოო შედეგი ---
    sendEvent("done", { tale: finalTale });
    res.end();
  } catch (error) {
    console.error("Error generating tale:", error.message);
    sendEvent("error", { error: "ზღაპრის გენერაცია ვერ მოხერხდა" });
    res.end();
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`ბებია-ბებია გაშვებულია: http://localhost:${PORT}`);
});
