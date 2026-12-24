import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/components/ui/sonner";

const formSchema = z.object({
  otp: z.string().length(6, "OTP must be exactly 6 digits"),
});

type OTPFormValues = z.infer<typeof formSchema>;

const RESEND_AFTER_SECONDS = 60;

/** The six digits sent to the email address, which finish making the account. */
export function useEmailCode() {
  const { verifyOtp, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(RESEND_AFTER_SECONDS);
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);

  const counting = secondsLeft > 0;
  useEffect(() => {
    if (!counting) return;
    const timer = setInterval(() => setSecondsLeft((left) => Math.max(0, left - 1)), 1000);
    return () => clearInterval(timer);
  }, [counting]);

  // Retrieve data passed from Register page
  const { name, email, password } = location.state || {};

  useEffect(() => {
    if (!email || !password || !name) {
      toast.error("Invalid session. Please register again.");
      navigate("/register");
    }
  }, [email, password, name, navigate]);

  const form = useForm<OTPFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      otp: "",
    },
  });

  const onSubmit = async (data: OTPFormValues) => {
    setIsLoading(true);
    setError(null);

    try {
      await verifyOtp(email, data.otp, name, password);
      toast.success("Account verified successfully!");
      navigate("/");
    } catch (err: any) {
      console.error("Verification error:", err);
      setError(err.message || "Verification failed. Please try again.");
      toast.error("Verification failed");
    } finally {
      setIsLoading(false);
    }
  };

  const resend = async () => {
    setResending(true);
    setError(null);
    setResent(false);
    try {
      await register(name, email, password);
      form.reset();
      setResent(true);
      setSecondsLeft(RESEND_AFTER_SECONDS);
    } catch (err: any) {
      setError(err.message || "We could not send a new code. Please try again.");
    } finally {
      setResending(false);
    }
  };

  return { form, onSubmit, isLoading, error, email: email as string | undefined, resend, resending, resent, secondsLeft };
}
