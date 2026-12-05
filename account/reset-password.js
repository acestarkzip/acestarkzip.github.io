(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const token = params.get("token");
  const isEnglish = params.get("lang") === "en";
  const t = isEnglish ? {
    title: "Reset Password | SSS ROBOTICS",
    pageTitle: "Set a new password.",
    description: "Use the password reset link sent to your email to set a new password.",
    formTitle: "Reset password", password: "New password", confirm: "Confirm password",
    hint: "Use at least 10 characters.", submit: "Update password",
    back: "← Back to sign in", login: "Sign in",
    invalid: "This reset link is missing or invalid. Request a new password reset email.",
    mismatch: "The passwords do not match.",
    success: "Password updated. You can now sign in with your new password.",
    error: "Could not reset the password. The link may have expired; request a new one."
  } : {
    title: "비밀번호 재설정 | SSS ROBOTICS",
    pageTitle: "새 비밀번호 설정.",
    description: "이메일로 전달된 재설정 링크를 통해 새 비밀번호를 설정하세요.",
    formTitle: "비밀번호 재설정", password: "새 비밀번호", confirm: "비밀번호 확인",
    hint: "10자 이상 입력해 주세요.", submit: "비밀번호 변경",
    back: "← 로그인으로 돌아가기", login: "로그인",
    invalid: "재설정 링크가 없거나 올바르지 않습니다. 비밀번호 재설정 메일을 다시 요청해 주세요.",
    mismatch: "비밀번호가 일치하지 않습니다.",
    success: "비밀번호가 변경되었습니다. 새 비밀번호로 로그인해 주세요.",
    error: "비밀번호를 변경하지 못했습니다. 링크가 만료되었을 수 있으니 다시 요청해 주세요."
  };
  document.documentElement.lang = isEnglish ? "en" : "ko";
  document.title = t.title;
  $("pageTitle").textContent = t.pageTitle;
  $("pageDescription").textContent = t.description;
  $("formTitle").textContent = t.formTitle;
  $("passwordLabel").textContent = t.password;
  $("confirmLabel").textContent = t.confirm;
  $("passwordHint").textContent = t.hint;
  $("submitButton").textContent = t.submit;
  $("backLink").textContent = t.back;
  $("accountLink").textContent = t.login;
  $("accountLink").href = isEnglish ? "/account/?lang=en" : "/account/";
  $("languageLink").href = isEnglish ? "/account/reset-password/" : "/account/reset-password/?lang=en";
  $("languageLink").textContent = isEnglish ? "한국어" : "EN";
  const home = document.querySelector(".account-brand");
  if (home) home.href = isEnglish ? "/en/" : "/";

  function message(text, error) {
    $("resetMessage").textContent = text;
    $("resetMessage").classList.toggle("error", Boolean(error));
  }

  if (!token) {
    $("submitButton").disabled = true;
    message(t.invalid, true);
  }

  $("resetForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!token) return;
    const password = $("newPassword").value;
    const confirm = $("confirmPassword").value;
    if (password.length < 10 || password.length > 128) {
      message(t.hint, true);
      return;
    }
    if (password !== confirm) {
      message(t.mismatch, true);
      return;
    }
    $("submitButton").disabled = true;
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({ newPassword: password, token: token })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || t.error);
      $("resetForm").hidden = true;
      message(t.success, false);
    } catch (error) {
      message(error.message || t.error, true);
    } finally {
      $("submitButton").disabled = false;
    }
  });
})();
