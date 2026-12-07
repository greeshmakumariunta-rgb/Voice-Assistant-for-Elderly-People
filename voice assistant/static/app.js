const statusMessage = document.querySelector("#voice-status");
const listenButton = document.querySelector("#listen-button");
const listenLabel = document.querySelector("#listen-label");
const feedback = document.querySelector("#reminder-feedback");
const reminderList = document.querySelector("#reminder-list");
const speechAvailable = "speechSynthesis" in window;
let voiceEnabled = true;
let notifiedReminders = new Set();
let activeRecognition;

function say(message) {
  if (!voiceEnabled || !speechAvailable) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(message);
  utterance.rate = 0.9;
  window.speechSynthesis.speak(utterance);
}

function announce(message) {
  statusMessage.textContent = message;
  say(message);
}

function setClock() {
  const now = new Date();
  document.querySelector("#clock").textContent = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  document.querySelector("#today").textContent = now.toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" });
}

function defaultReminderTime() {
  const now = new Date(Date.now() + 60 * 60 * 1000);
  now.setMinutes(0, 0, 0);
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  document.querySelector("#reminder-time-input").value = local.toISOString().slice(0, 16);
}

function formatReminderDate(value) {
  const date = new Date(value);
  return date.toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

async function loadReminders() {
  const response = await fetch("/api/reminders");
  if (!response.ok) throw new Error("Could not load reminders.");
  const reminders = await response.json();
  reminderList.replaceChildren();
  document.querySelector("#reminder-count").textContent = `${reminders.length} ${reminders.length === 1 ? "reminder" : "reminders"}`;

  for (const reminder of reminders) {
    const item = document.createElement("li");
    item.className = "reminder-item";
    const detail = document.createElement("div");
    const name = document.createElement("span");
    name.className = "reminder-name";
    name.textContent = reminder.title;
    const time = document.createElement("span");
    time.className = "reminder-time";
    time.textContent = formatReminderDate(reminder.remind_at);
    detail.append(name, time);

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "delete-button";
    remove.textContent = "✕";
    remove.setAttribute("aria-label", `Delete reminder: ${reminder.title}`);
    remove.addEventListener("click", () => deleteReminder(reminder.id));
    item.append(detail, remove);
    reminderList.append(item);
  }
  checkDueReminders(reminders);
}

function checkDueReminders(reminders) {
  const now = Date.now();
  for (const reminder of reminders) {
    const key = `${reminder.id}:${reminder.remind_at}`;
    const due = new Date(reminder.remind_at).getTime();
    if (due <= now && !notifiedReminders.has(key)) {
      notifiedReminders.add(key);
      announce(`Reminder: ${reminder.title}`);
    }
  }
}

async function deleteReminder(id) {
  const response = await fetch(`/api/reminders/${encodeURIComponent(id)}`, { method: "DELETE" });
  if (!response.ok) {
    feedback.textContent = "I couldn't remove that reminder. Please try again.";
    return;
  }
  feedback.textContent = "Reminder removed.";
  await loadReminders();
}

document.querySelector("#reminder-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const title = document.querySelector("#reminder-title-input").value.trim();
  const remindAt = document.querySelector("#reminder-time-input").value;
  const response = await fetch("/api/reminders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title, remind_at: remindAt }),
  });
  const result = await response.json();
  if (!response.ok) {
    feedback.textContent = result.error || "I couldn't save that reminder. Please try again.";
    return;
  }
  feedback.textContent = `Reminder added: ${result.title}.`;
  document.querySelector("#reminder-title-input").value = "";
  await loadReminders();
  say(`Reminder added: ${result.title}`);
});

function getContact() {
  try {
    return JSON.parse(localStorage.getItem("kindvoice-contact") || "{}");
  } catch (error) {
    console.error("Could not read the saved contact.", error);
    return {};
  }
}

function validPhone(phone) {
  return /^\+?[0-9][0-9\s().-]{5,28}$/.test(phone);
}

function contactPhone() {
  const phone = getContact().phone || "";
  if (!validPhone(phone)) {
    announce("Please save a valid trusted contact phone number first.");
    document.querySelector("#contact-title").scrollIntoView({ behavior: "smooth" });
    document.querySelector("#contact-phone").focus();
    return null;
  }
  return phone.replace(/[^\d+]/g, "");
}

function startCall() {
  const phone = contactPhone();
  if (phone) window.location.href = `tel:${phone}`;
}

function startSos() {
  const phone = contactPhone();
  if (!phone) return;
  const name = getContact().name || "there";
  const message = `I need help. Please contact me as soon as you can.`;
  announce(`Opening a message to ${name}. Please send it when you are ready.`);
  window.location.href = `sms:${phone}?body=${encodeURIComponent(message)}`;
}

function parseSpokenTime(text) {
  const match = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?\b/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2] || 0);
  const meridiem = (match[3] || "").replaceAll(".", "").toLowerCase();
  if (hour > 23 || minute > 59 || (meridiem && (hour < 1 || hour > 12))) return null;
  if (meridiem === "pm" && hour < 12) hour += 12;
  if (meridiem === "am" && hour === 12) hour = 0;
  const now = new Date();
  const target = new Date(now);
  target.setHours(hour, minute, 0, 0);
  if (target <= now) target.setDate(target.getDate() + 1);
  return target;
}

async function handleCommand(rawText) {
  const text = rawText.toLowerCase();
  if (/\b(reminder|remind me|medicine|medication)\b/.test(text)) {
    const time = parseSpokenTime(text);
    const title = text
      .replace(/\b(set|create|add|a|an|reminder|remind me|to|at|for|please)\b/g, " ")
      .replace(/\b\d{1,2}(?::\d{2})?\s*(a\.?m\.?|p\.?m\.?)?\b/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!time) {
      announce("I heard you want a reminder. Please add the reminder and time using the form below.");
      document.querySelector("#reminder-section").scrollIntoView({ behavior: "smooth" });
      return;
    }
    const reminderTitle = title || "Take my medicine";
    const localDate = new Date(time.getTime() - time.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    const response = await fetch("/api/reminders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: reminderTitle, remind_at: localDate }),
    });
    if (!response.ok) {
      announce("I couldn't save that reminder. Please try again.");
      return;
    }
    await loadReminders();
    announce(`Okay, I set a reminder for ${reminderTitle} at ${time.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.`);
    return;
  }
  if (/\b(call|phone|ring)\b/.test(text)) return startCall();
  if (/\b(help|emergency|sos)\b/.test(text)) return startSos();
  if (/\btime\b/.test(text)) {
    const message = `It is ${new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.`;
    announce(message);
    return;
  }
  if (/\b(reminders|schedule|appointments)\b/.test(text)) {
    await loadReminders();
    document.querySelector("#reminder-section").scrollIntoView({ behavior: "smooth" });
    announce("Here are your reminders.");
    return;
  }
  announce("Sorry, I didn't quite understand. You can ask me to set a reminder, call your contact, or tell you the time.");
}

function listen() {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) {
    announce("Voice recognition isn't available in this browser. You can use the buttons and forms instead.");
    return;
  }
  if (activeRecognition) activeRecognition.abort();
  activeRecognition = new Recognition();
  activeRecognition.lang = navigator.language || "en-US";
  activeRecognition.interimResults = false;
  activeRecognition.maxAlternatives = 1;
  activeRecognition.onstart = () => {
    listenButton.setAttribute("aria-busy", "true");
    listenLabel.textContent = "Listening…";
    statusMessage.textContent = "I'm listening. Go ahead.";
  };
  activeRecognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    statusMessage.textContent = `I heard: “${transcript}”`;
    handleCommand(transcript).catch((error) => {
      console.error("Could not process the voice command.", error);
      announce("Something went wrong. Please try again.");
    });
  };
  activeRecognition.onerror = (event) => {
    announce(event.error === "not-allowed"
      ? "Microphone access is blocked. Please allow it in your browser settings."
      : "I couldn't hear that clearly. Please try again or use the buttons.");
  };
  activeRecognition.onend = () => {
    listenButton.removeAttribute("aria-busy");
    listenLabel.textContent = "Tap to speak";
    activeRecognition = null;
  };
  activeRecognition.start();
}

listenButton.addEventListener("click", listen);
document.querySelector("#speak-toggle").addEventListener("click", (event) => {
  voiceEnabled = !voiceEnabled;
  event.currentTarget.textContent = voiceEnabled ? "🔊 Voice on" : "🔇 Voice off";
  event.currentTarget.setAttribute("aria-pressed", String(voiceEnabled));
  if (!voiceEnabled && speechAvailable) window.speechSynthesis.cancel();
});

document.querySelectorAll("[data-action]").forEach((button) => {
  button.addEventListener("click", async () => {
    const action = button.dataset.action;
    if (action === "call") return startCall();
    if (action === "sos") return startSos();
    if (action === "time") {
      announce(`It is ${new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.`);
      return;
    }
    await loadReminders();
    document.querySelector("#reminder-section").scrollIntoView({ behavior: "smooth" });
    announce("Here are your reminders.");
  });
});

const savedContact = getContact();
document.querySelector("#contact-name").value = savedContact.name || "";
document.querySelector("#contact-phone").value = savedContact.phone || "";
document.querySelector("#contact-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = document.querySelector("#contact-name").value.trim();
  const phone = document.querySelector("#contact-phone").value.trim();
  if (phone && !validPhone(phone)) {
    announce("Please enter a valid phone number, including the country code if needed.");
    return;
  }
  try {
    localStorage.setItem("kindvoice-contact", JSON.stringify({ name, phone }));
  } catch (error) {
    console.error("Could not save the trusted contact.", error);
    announce("I couldn't save the contact in this browser. Please check your browser storage settings.");
    return;
  }
  announce(phone ? `Trusted contact ${name || ""} saved.` : "Trusted contact removed.");
});

setClock();
defaultReminderTime();
loadReminders().catch((error) => {
  console.error(error);
  feedback.textContent = "I couldn't load your reminders. Please refresh the page.";
});
window.setInterval(setClock, 15000);
window.setInterval(() => loadReminders().catch((error) => console.error("Reminder check failed.", error)), 30000);
