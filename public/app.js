async function generateTale() {
  const childName = document.getElementById("childName").value.trim();
  const childAge = document.getElementById("childAge").value;
  const duration = document.querySelector('input[name="duration"]:checked').value;
  const theme = document.querySelector('input[name="theme"]:checked').value;

  const btn = document.getElementById("generateBtn");
  const btnText = btn.querySelector(".btn-text");
  const btnLoading = btn.querySelector(".btn-loading");
  const taleSection = document.getElementById("taleSection");
  const taleContent = document.getElementById("taleContent");
  const errorMessage = document.getElementById("errorMessage");
  const progressBar = document.getElementById("progressBar");
  const progressSteps = document.querySelectorAll(".progress-step");

  btn.disabled = true;
  btnText.style.display = "none";
  btnLoading.style.display = "inline";
  errorMessage.style.display = "none";
  taleSection.style.display = "none";
  progressBar.style.display = "flex";

  // Reset progress steps
  progressSteps.forEach((step) => {
    step.classList.remove("active", "done");
  });

  try {
    const response = await fetch("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ childName, childAge, duration, theme }),
    });

    if (!response.ok) {
      throw new Error("დაფიქსირდა შეცდომა");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      // Parse SSE events from buffer
      const lines = buffer.split("\n");
      buffer = "";

      let eventType = null;
      for (const line of lines) {
        if (line.startsWith("event: ")) {
          eventType = line.slice(7).trim();
        } else if (line.startsWith("data: ") && eventType) {
          const data = JSON.parse(line.slice(6));

          if (eventType === "progress") {
            updateProgress(data.step, progressSteps);
            btnLoading.textContent = data.message;
          } else if (eventType === "done") {
            // Mark all steps as done
            progressSteps.forEach((step) => {
              step.classList.remove("active");
              step.classList.add("done");
            });
            taleContent.textContent = data.tale;
            taleSection.style.display = "block";
            taleSection.scrollIntoView({ behavior: "smooth", block: "start" });
          } else if (eventType === "error") {
            throw new Error(data.error || "დაფიქსირდა შეცდომა");
          }
          eventType = null;
        } else if (line !== "") {
          // Incomplete line, keep in buffer
          buffer += line + "\n";
        }
      }
    }
  } catch (err) {
    errorMessage.textContent = err.message;
    errorMessage.style.display = "block";
  } finally {
    btn.disabled = false;
    btnText.style.display = "inline";
    btnLoading.style.display = "none";
    progressBar.style.display = "none";
  }
}

function updateProgress(currentStep, steps) {
  steps.forEach((step, index) => {
    const stepNum = index + 1;
    step.classList.remove("active", "done");
    if (stepNum < currentStep) {
      step.classList.add("done");
    } else if (stepNum === currentStep) {
      step.classList.add("active");
    }
  });
}
