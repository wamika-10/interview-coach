import { useState, useRef } from "react"

function App() {
  const [jobDescription, setJobDescription] = useState("")
  const [resumeText, setResumeText] = useState("")
  const [questions, setQuestions] = useState([])
  const [currentQuestion, setCurrentQuestion] = useState(0)
  const [userAnswer, setUserAnswer] = useState("")
  const [feedback, setFeedback] = useState([])
  const [loading, setLoading] = useState(false)
  const [stage, setStage] = useState("input")
  const [isListening, setIsListening] = useState(false)
  const recognitionRef = useRef(null)

  // PDF Upload Handler
  const handleResumeUpload = async (event) => {
    const file = event.target.files[0]
    const pdfjsLib = await import("pdfjs-dist")
    pdfjsLib.GlobalWorkerOptions.workerSrc = `/pdf.worker.min.mjs`
    const arrayBuffer = await file.arrayBuffer()
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise
    let fullText = ""
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i)
      const content = await page.getTextContent()
      const pageText = content.items.map(item => item.str).join(" ")
      fullText += pageText + "\n"
    }
    setResumeText(fullText)
  }

  // Speech to Text Handler
  const startListening = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      alert("Your browser doesn't support speech recognition. Please use Chrome!")
      return
    }
    const recognition = new SpeechRecognition()
    recognition.continuous = true
    recognition.interimResults = true
    recognition.lang = "en-US"

    recognition.onresult = (event) => {
      let transcript = ""
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript
      }
      setUserAnswer(transcript)
    }

    recognition.start()
    recognitionRef.current = recognition
    setIsListening(true)
  }

  const stopListening = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop()
    }
    setIsListening(false)
  }

  // Generate Questions
  const generateQuestions = async () => {
    if (!jobDescription) {
      alert("Please paste a job description first!")
      return
    }
    setLoading(true)
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${import.meta.env.VITE_GROQ_API_KEY}`
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        messages: [{
          role: "user",
          content: `You are an expert technical interviewer.

Job Description:
${jobDescription}

${resumeText ? `Candidate's Resume:
${resumeText}

Generate 5 interview questions based BOTH on the job description AND the candidate's resume. Ask about specific projects, skills, and experiences mentioned in their resume.` : `Generate exactly 5 interview questions based on the job description. Mix technical and behavioral questions.`}

Respond ONLY in this JSON format, no extra text:
{
  "questions": [
    "Question 1 here",
    "Question 2 here",
    "Question 3 here",
    "Question 4 here",
    "Question 5 here"
  ]
}`
        }]
      })
    })
    const data = await response.json()
    const text = data.choices[0].message.content
    const cleaned = text.replace(/```json|```/g, "").trim()
    const parsed = JSON.parse(cleaned)
    setQuestions(parsed.questions)
    setStage("interview")
    setLoading(false)
  }

  // Submit Answer
  const submitAnswer = async () => {
    if (!userAnswer) {
      alert("Please type or speak your answer first!")
      return
    }
    if (isListening) stopListening()
    setLoading(true)
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${import.meta.env.VITE_GROQ_API_KEY}`
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        messages: [{
          role: "user",
          content: `You are an expert interviewer giving feedback.

Question: ${questions[currentQuestion]}
Candidate's Answer: ${userAnswer}

Give brief constructive feedback and a score out of 10.
Respond ONLY in this JSON format:
{
  "score": 7,
  "feedback": "Your feedback here",
  "improvement": "How to improve this answer"
}`
        }]
      })
    })
    const data = await response.json()
    const text = data.choices[0].message.content
    const cleaned = text.replace(/```json|```/g, "").trim()
    const parsed = JSON.parse(cleaned)
    const newFeedback = [...feedback, parsed]
    setFeedback(newFeedback)
    setUserAnswer("")
    if (currentQuestion + 1 < questions.length) {
      setCurrentQuestion(currentQuestion + 1)
    } else {
      setStage("results")
    }
    setLoading(false)
  }

  return (
    <div style={{ maxWidth: "800px", margin: "0 auto", padding: "20px", fontFamily: "Arial" }}>

      {/* Header */}
      <h1 style={{ textAlign: "center", color: "#7c3aed" }}>🎤 AI Interview Coach</h1>
      <p style={{ textAlign: "center", color: "#666" }}>
        Upload your resume + paste a job description for a personalized mock interview
      </p>

      {/* INPUT STAGE */}
      {stage === "input" && (
        <div style={{ marginTop: "30px" }}>

          {/* Resume Upload */}
          <div style={{ border: "2px dashed #7c3aed", borderRadius: "10px", padding: "20px", marginBottom: "20px" }}>
            <h2>📄 Your Resume (Optional)</h2>
            <p style={{ color: "#666" }}>Upload your resume so AI can ask about YOUR specific projects</p>
            <input type="file" accept=".pdf" onChange={handleResumeUpload} />
            {resumeText && (
              <p style={{ color: "green", marginTop: "10px" }}>✅ Resume uploaded successfully!</p>
            )}
          </div>

          {/* Job Description */}
          <div style={{ border: "2px dashed #7c3aed", borderRadius: "10px", padding: "20px", marginBottom: "20px" }}>
            <h2>📋 Job Description</h2>
            <textarea
              rows={8}
              style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #ccc", fontSize: "14px" }}
              placeholder="Paste the job description here..."
              onChange={(e) => setJobDescription(e.target.value)}
            />
          </div>

          <div style={{ textAlign: "center" }}>
            <button
              onClick={generateQuestions}
              style={{ backgroundColor: "#7c3aed", color: "white", padding: "12px 40px", fontSize: "16px", borderRadius: "8px", border: "none", cursor: "pointer" }}>
              {loading ? "⏳ Generating Questions..." : "🚀 Start Interview"}
            </button>
          </div>
        </div>
      )}

      {/* INTERVIEW STAGE */}
      {stage === "interview" && (
        <div style={{ marginTop: "30px" }}>

          {/* Progress */}
          <p style={{ color: "#7c3aed", fontWeight: "bold" }}>
            Question {currentQuestion + 1} of {questions.length}
          </p>
          <div style={{ backgroundColor: "#e5e7eb", borderRadius: "10px", height: "8px", marginBottom: "30px" }}>
            <div style={{
              backgroundColor: "#7c3aed",
              width: `${((currentQuestion + 1) / questions.length) * 100}%`,
              height: "8px",
              borderRadius: "10px"
            }} />
          </div>

          {/* Question */}
          <div style={{ backgroundColor: "#f5f3ff", border: "2px solid #7c3aed", borderRadius: "10px", padding: "20px", marginBottom: "20px" }}>
            <h3 style={{ color: "#7c3aed" }}>❓ {questions[currentQuestion]}</h3>
          </div>

          {/* Answer Box */}
          <textarea
            rows={6}
            value={userAnswer}
            style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #ccc", fontSize: "14px" }}
            placeholder="Type your answer here or use the microphone below..."
            onChange={(e) => setUserAnswer(e.target.value)}
          />

          {/* Microphone Button */}
          <div style={{ textAlign: "center", marginTop: "10px" }}>
            <button
              onClick={isListening ? stopListening : startListening}
              style={{
                backgroundColor: isListening ? "#dc2626" : "#16a34a",
                color: "white",
                padding: "10px 30px",
                fontSize: "14px",
                borderRadius: "8px",
                border: "none",
                cursor: "pointer",
                marginRight: "10px"
              }}>
              {isListening ? "⏹️ Stop Speaking" : "🎤 Speak Answer"}
            </button>

            <button
              onClick={submitAnswer}
              style={{ backgroundColor: "#7c3aed", color: "white", padding: "10px 30px", fontSize: "14px", borderRadius: "8px", border: "none", cursor: "pointer" }}>
              {loading ? "⏳ Getting Feedback..." : "✅ Submit Answer"}
            </button>
          </div>

          {isListening && (
            <p style={{ textAlign: "center", color: "#dc2626", marginTop: "10px" }}>
              🔴 Listening... speak your answer
            </p>
          )}

          {/* Previous Feedback */}
          {feedback.length > 0 && (
            <div style={{ marginTop: "30px" }}>
              <h3>Previous Feedback:</h3>
              {feedback.map((f, i) => (
                <div key={i} style={{ backgroundColor: "#f0fdf4", border: "1px solid #16a34a", borderRadius: "10px", padding: "15px", marginBottom: "10px" }}>
                  <p><strong>Q{i + 1} Score: {f.score}/10</strong></p>
                  <p>💬 {f.feedback}</p>
                  <p>💡 {f.improvement}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* RESULTS STAGE */}
      {stage === "results" && (
        <div style={{ marginTop: "30px", textAlign: "center" }}>
          <h2>🎉 Interview Complete!</h2>
          <div style={{
            display: "inline-block",
            backgroundColor: "#7c3aed",
            color: "white",
            borderRadius: "50%",
            width: "120px",
            height: "120px",
            lineHeight: "120px",
            fontSize: "28px",
            fontWeight: "bold",
            margin: "20px"
          }}>
            {Math.round(feedback.reduce((sum, f) => sum + f.score, 0) / feedback.length)}/10
          </div>
          <p style={{ color: "#666", fontSize: "18px" }}>Overall Score</p>

          <div style={{ textAlign: "left", marginTop: "20px" }}>
            {feedback.map((f, i) => (
              <div key={i} style={{ backgroundColor: "#f5f3ff", border: "1px solid #7c3aed", borderRadius: "10px", padding: "15px", marginBottom: "15px" }}>
                <p style={{ color: "#7c3aed" }}><strong>Question {i + 1}</strong></p>
                <p><strong>Score: {f.score}/10</strong></p>
                <p>💬 {f.feedback}</p>
                <p>💡 Improvement: {f.improvement}</p>
              </div>
            ))}
          </div>

          <button
            onClick={() => { setStage("input"); setQuestions([]); setFeedback([]); setCurrentQuestion(0); setResumeText(""); setUserAnswer("") }}
            style={{ backgroundColor: "#7c3aed", color: "white", padding: "12px 40px", fontSize: "16px", borderRadius: "8px", border: "none", cursor: "pointer", marginTop: "20px" }}>
            🔄 Start New Interview
          </button>
        </div>
      )}

    </div>
  )
}

export default App