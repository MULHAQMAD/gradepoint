const PROFILES_KEY = "gradpulse_profiles";
const SESSION_KEY = "gradpulse_session";

function writeCookie(name, value, days = 14) {
  const maxAge = days * 86400;
  document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; max-age=${maxAge}; path=/; SameSite=Lax`;
}

function readCookie(name) {
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(encodeURIComponent(name) + "="));
  return match ? decodeURIComponent(match.split("=").slice(1).join("=")) : null;
}

function getProfiles() {
  try {
    return JSON.parse(localStorage.getItem(PROFILES_KEY)) || [];
  } catch (_) {
    return [];
  }
}

function saveProfiles(list) {
  localStorage.setItem(PROFILES_KEY, JSON.stringify(list));
}

function setMsg(text) {
  const box = document.getElementById("authMessage");
  if (box) box.textContent = text;
}

function startSession(profile, persistCookie = true) {
  const payload = JSON.stringify({
    username: profile.username,
    fullName: profile.fullName || profile.username,
    matricNo: profile.matricNo || ""
  });
  localStorage.setItem(SESSION_KEY, payload);
  if (persistCookie) {
    writeCookie(SESSION_KEY, payload, 14);
  }
  window.location.href = "index.html";
}

document.addEventListener("DOMContentLoaded", () => {
  const showLoginBtn = document.getElementById("showLoginTab");
  const showSignupBtn = document.getElementById("showSignupTab");
  const loginForm = document.getElementById("loginForm");
  const signupForm = document.getElementById("signupForm");

  const lastUser = readCookie("gradpulse_last_user");
  if (lastUser) {
    document.getElementById("loginUsername").value = lastUser;
  }

  showLoginBtn.addEventListener("click", () => {
    showLoginBtn.classList.add("active");
    showSignupBtn.classList.remove("active");
    loginForm.classList.remove("hidden");
    signupForm.classList.add("hidden");
    setMsg("");
  });

  showSignupBtn.addEventListener("click", () => {
    showSignupBtn.classList.add("active");
    showLoginBtn.classList.remove("active");
    signupForm.classList.remove("hidden");
    loginForm.classList.add("hidden");
    setMsg("");
  });

  document.getElementById("quickDemoBtn").addEventListener("click", () => {
    const demoProfile = {
      username: "demo_student",
      fullName: "Demo Student",
      matricNo: "DEMO/CSC/26/001"
    };
    const profiles = getProfiles();
    if (!profiles.some((p) => p.username === demoProfile.username)) {
      profiles.push(demoProfile);
      saveProfiles(profiles);
    }
    startSession(demoProfile, true);
  });

  signupForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const fullName = document.getElementById("regFullName").value.trim();
    const matricNo = document.getElementById("regMatricNo").value.trim();
    const username = document.getElementById("regUsername").value.trim().toLowerCase();
    const passcode = document.getElementById("regPasscode").value;

    if (!fullName || !matricNo || !username || !passcode) {
      setMsg("Please fill out all demo profile fields.");
      return;
    }

    const profiles = getProfiles();
    if (profiles.some((p) => p.username === username)) {
      setMsg("That profile username already exists in local storage.");
      return;
    }

    const newProfile = { fullName, matricNo, username, passcode };
    profiles.push(newProfile);
    saveProfiles(profiles);
    startSession(newProfile, true);
  });

  loginForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const identifier = document.getElementById("loginUsername").value.trim();
    const passcode = document.getElementById("loginPasscode").value;
    const remember = document.getElementById("rememberCookieCheck").checked;

    if (!identifier) {
      setMsg("Enter a username or matriculation number.");
      return;
    }

    const profiles = getProfiles();
    const matched = profiles.find(
      (p) =>
        p.username.toLowerCase() === identifier.toLowerCase() ||
        (p.matricNo && p.matricNo.toLowerCase() === identifier.toLowerCase())
    );

    if (matched) {
      if (matched.passcode && passcode && matched.passcode !== passcode) {
        setMsg("Passcode does not match the saved local demo profile.");
        return;
      }
      startSession(matched, remember);
      return;
    }

    const instantUser = {
      username: identifier.toLowerCase().replace(/[^a-z0-9_]/g, "_") || "demo_user",
      fullName: identifier,
      matricNo: identifier.includes("/") ? identifier.toUpperCase() : ""
    };
    profiles.push(instantUser);
    saveProfiles(profiles);
    startSession(instantUser, remember);
  });
});