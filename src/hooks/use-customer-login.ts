import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import type { ConfirmationResult, User } from "firebase/auth";

import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/components/ui/sonner";
import { startGoogleSignIn } from "@/lib/googleSignIn";
import {
  PHONE_CODE_LENGTH,
  RESEND_AFTER_SECONDS,
  cleanName,
  isIndianMobile,
  isWrongCode,
  phoneLoginMessage,
  toE164,
} from "@/lib/phoneLogin";

type PhoneAuthModule = typeof import("@/lib/firebasePhoneAuth");
type Step = "phone" | "code" | "name";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isFirebaseError(error: unknown) {
  const code = String((error as { code?: unknown })?.code || "");
  return code.startsWith("auth/") || code.startsWith("phone-login/");
}

function errorText(error: unknown, fallback: string) {
  const message = (error as { message?: unknown })?.message;
  return typeof message === "string" && message.trim() ? message : fallback;
}

/**
 * How a customer gets in: the mobile number and an SMS code, with Google and email kept.
 * The phone page and the desktop page draw it differently; the steps are these for both.
 */
export function useCustomerLogin({ onIn }: { /** Shown instead of the home page when the customer was not on the way to somewhere. */ onIn?: () => void } = {}) {
  const { login, loginWithPhone } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const isMounted = useRef(true);

  const [mode, setMode] = useState<"phone" | "email">("phone");
  const [step, setStep] = useState<Step>("phone");
  const [banner, setBanner] = useState<string | null>(null);

  // The number
  const [digits, setDigits] = useState("");
  const [sending, setSending] = useState(false);
  const [phoneError, setPhoneError] = useState<string | null>(null);

  // The code
  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [wrongCode, setWrongCode] = useState(false);
  const [serverFailed, setServerFailed] = useState(false);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [resent, setResent] = useState(false);

  // The name, the first time only
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);

  // Email and password, for accounts made that way
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const loginController = useRef<AbortController | null>(null);

  const [googleBusy, setGoogleBusy] = useState(false);

  const phoneAuthRef = useRef<Promise<PhoneAuthModule> | null>(null);
  const confirmationRef = useRef<ConfirmationResult | null>(null);
  const firebaseUserRef = useRef<User | null>(null);
  const captchaBoxRef = useRef<HTMLDivElement>(null);
  const phoneInputRef = useRef<HTMLInputElement>(null);
  const codeInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);

  const loadPhoneAuth = useCallback(() => {
    if (!phoneAuthRef.current) {
      phoneAuthRef.current = import("@/lib/firebasePhoneAuth").catch((error) => {
        phoneAuthRef.current = null;
        throw error;
      });
    }
    return phoneAuthRef.current;
  }, []);

  useEffect(() => {
    isMounted.current = true;
    // Fetch the Firebase part early, so Get code answers at once.
    void loadPhoneAuth().catch(() => undefined);
    return () => {
      isMounted.current = false;
      loginController.current?.abort();
      phoneAuthRef.current?.then((phoneAuth) => phoneAuth.resetPhoneVerifier()).catch(() => undefined);
    };
  }, [loadPhoneAuth]);

  // Email confirmation links and Google errors arrive in the address.
  useEffect(() => {
    const confirmed = searchParams.get("confirmed");
    const err = searchParams.get("error");
    // A login token in the address is never accepted (checklist #11): someone else's
    // link must not sign you in to their account. Google sign-in finishes on /auth/success.

    if (confirmed === "1") {
      toast.success("Email confirmed. You can log in now.");
      setSearchParams({}, { replace: true });
    } else if (confirmed === "already") {
      toast.success("Email was already confirmed. You can log in.");
      setSearchParams({}, { replace: true });
    } else if (err === "invalid_token") {
      setBanner("Invalid or expired confirmation link. Please request a new one or try logging in.");
      setSearchParams({}, { replace: true });
    } else if (err === "confirm_failed") {
      setBanner("Confirmation failed. Please try again or contact support.");
      setSearchParams({}, { replace: true });
    } else if (
      err === "google_auth_failed" ||
      err === "google_token_error" ||
      err === "google_callback_exception"
    ) {
      setBanner("Google login did not work. Please try again.");
      setSearchParams({}, { replace: true });
    } else if (err === "google_page_updated") {
      // An older copy of this page started Google sign-in; the server sent it here so the
      // latest website loads (see routes/auth.js /google/url).
      setBanner("ResQNow was just updated. Please tap Continue with Google again.");
      setSearchParams({}, { replace: true });
    } else if (err === "server_config") {
      setBanner("Server configuration error. Please contact admin.");
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  // The resend countdown runs only while the code is on screen.
  useEffect(() => {
    if (step !== "code") return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [step]);

  // Each step puts the cursor where the customer types next.
  useEffect(() => {
    const target = mode === "email" ? emailInputRef : step === "code" ? codeInputRef : step === "name" ? nameInputRef : null;
    target?.current?.focus();
  }, [mode, step]);

  const finish = () => {
    const isProfileLogin = searchParams.get("from") === "profile";
    const returnUrl = sessionStorage.getItem("returnUrl");
    sessionStorage.removeItem("returnUrl");
    if (!isProfileLogin && returnUrl) navigate(returnUrl);
    else if (onIn) onIn();
    else navigate("/");
  };

  const sendCode = async (again = false) => {
    if (!isIndianMobile(digits) || sending) return;
    const box = captchaBoxRef.current;
    if (!box) return;
    setSending(true);
    setPhoneError(null);
    setCodeError(null);
    setWrongCode(false);
    setServerFailed(false);
    setResent(false);
    try {
      const phoneAuth = await loadPhoneAuth();
      confirmationRef.current = await phoneAuth.sendPhoneCode(toE164(digits), box);
      firebaseUserRef.current = null;
      if (!isMounted.current) return;
      setCode("");
      setStep("code");
      setResendAt(Date.now() + RESEND_AFTER_SECONDS * 1000);
      setNow(Date.now());
      setResent(again);
      if (again) codeInputRef.current?.focus();
    } catch (error) {
      console.error("[Phone login] Could not send the code:", error);
      if (!isMounted.current) return;
      const message = phoneLoginMessage(error, "send");
      if (again) setCodeError(message);
      else setPhoneError(message);
    } finally {
      if (isMounted.current) setSending(false);
    }
  };

  const checkCode = async (value: string) => {
    const confirmation = confirmationRef.current;
    if (!confirmation || checking || value.length !== PHONE_CODE_LENGTH) return;
    setChecking(true);
    setCodeError(null);
    setWrongCode(false);
    setServerFailed(false);
    setResent(false);
    try {
      const phoneAuth = await loadPhoneAuth();
      if (!firebaseUserRef.current) {
        firebaseUserRef.current = await phoneAuth.confirmPhoneCode(confirmation, value);
      }
      const idToken = await firebaseUserRef.current.getIdToken();
      const outcome = await loginWithPhone(idToken);
      if (!isMounted.current) return;
      if (outcome.needsName) {
        setStep("name");
        return;
      }
      await phoneAuth.endFirebasePhoneSession();
      toast.success("Login successful!");
      finish();
    } catch (error) {
      console.error("[Phone login] Could not check the code:", error);
      if (!isMounted.current) return;
      if (isFirebaseError(error)) {
        setCodeError(phoneLoginMessage(error, "confirm"));
        setWrongCode(isWrongCode(error));
      } else {
        // Firebase accepted the code; our server did not answer. Trying again needs no new code.
        setCodeError(errorText(error, "Login failed. Please try again."));
        setServerFailed(true);
      }
    } finally {
      if (isMounted.current) setChecking(false);
    }
  };

  const changeNumber = () => {
    confirmationRef.current = null;
    firebaseUserRef.current = null;
    setStep("phone");
    setCode("");
    setCodeError(null);
    setWrongCode(false);
    setServerFailed(false);
    setResent(false);
    window.setTimeout(() => phoneInputRef.current?.focus(), 0);
  };

  const saveName = async (event: FormEvent) => {
    event.preventDefault();
    const clean = cleanName(name);
    if (!clean) {
      setNameError("Please type your name.");
      nameInputRef.current?.focus();
      return;
    }
    const firebaseUser = firebaseUserRef.current;
    if (!firebaseUser) {
      changeNumber();
      return;
    }
    setSaving(true);
    setNameError(null);
    try {
      const idToken = await firebaseUser.getIdToken();
      await loginWithPhone(idToken, clean);
      const phoneAuth = await loadPhoneAuth();
      await phoneAuth.endFirebasePhoneSession();
      toast.success(`Welcome to ResQNow, ${clean.split(" ")[0]}!`);
      finish();
    } catch (error) {
      console.error("[Phone login] Could not save the name:", error);
      if (isMounted.current) setNameError(errorText(error, "Could not save your name. Please try again."));
    } finally {
      if (isMounted.current) setSaving(false);
    }
  };

  const emailLogin = async (event: FormEvent) => {
    event.preventDefault();
    if (emailBusy) return;
    const cleanEmail = email.trim();
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      setEmailError("Please enter a valid email address.");
      return;
    }
    if (password.length < 6) {
      setEmailError("Password must be at least 6 characters.");
      return;
    }
    setEmailBusy(true);
    setEmailError(null);
    const controller = new AbortController();
    loginController.current = controller;
    try {
      const result = await login(cleanEmail, password, { signal: controller.signal });
      if (result.user) {
        const role = String(result?.role || result?.user?.role || "").trim().toLowerCase();
        if (role === "admin") {
          toast.success("Admin login successful!");
          navigate("/admin/dashboard");
          return;
        }
        toast.success("Login successful!");
        finish();
      }
    } catch (submitError) {
      if ((submitError as { name?: unknown })?.name === "AbortError") return;
      console.error("Login error:", submitError);
      if (!isMounted.current) return;
      const message = errorText(submitError, "Invalid email or password");
      if (
        message.includes("Email not confirmed") ||
        message.includes("email_not_confirmed") ||
        message.includes("confirm your email")
      ) {
        setEmailError("Please confirm your email before logging in. Check your inbox for the confirmation link.");
      } else {
        setEmailError(message);
      }
    } finally {
      loginController.current = null;
      if (isMounted.current) setEmailBusy(false);
    }
  };

  const handleGoogleLogin = async () => {
    try {
      if (!isMounted.current) return;
      setGoogleBusy(true);

      window.location.href = await startGoogleSignIn();
    } catch (googleError) {
      console.error("Google Login Error:", googleError);
      if (isMounted.current) {
        toast.error(googleError instanceof Error && !(googleError instanceof TypeError) && googleError.message ? googleError.message : "Something went wrong with Google Login");
      }
    } finally {
      if (isMounted.current) {
        setGoogleBusy(false);
      }
    }
  };

  const numberReady = isIndianMobile(digits);
  const secondsLeft = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const showPhone = mode === "phone" && step === "phone";
  const showCode = mode === "phone" && step === "code";
  const showName = mode === "phone" && step === "name";

  return {
    banner, setBanner, mode, setMode, step, digits, setDigits, sending, phoneError, setPhoneError, code, setCode,
    checking, codeError, setCodeError, wrongCode, setWrongCode, serverFailed, setServerFailed, resent, name, setName,
    saving, nameError, setNameError, email, setEmail, password, setPassword, showPassword, setShowPassword,
    emailBusy, emailError, setEmailError, googleBusy, captchaBoxRef, phoneInputRef, codeInputRef, nameInputRef,
    emailInputRef, sendCode, checkCode, changeNumber, saveName, emailLogin, handleGoogleLogin, numberReady,
    secondsLeft, showPhone, showCode, showName,
  };
}
