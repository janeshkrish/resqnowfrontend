import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/components/ui/sonner";
import { startGoogleSignIn } from "@/lib/googleSignIn";

const formSchema = z
  .object({
    name: z.string().min(2, "Name must be at least 2 characters"),
    email: z.string().email("Please enter a valid email address"),
    password: z.string().min(8, "Password must be at least 8 characters"),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

type RegisterFormValues = z.infer<typeof formSchema>;

/** Making an account with an email address and a password. The code sent to the email finishes it. */
export function useEmailSignUp() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isMounted = useRef(true);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  const form = useForm<RegisterFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
    },
  });

  const onSubmit = async (data: RegisterFormValues) => {
    if (!isMounted.current) return;
    setIsLoading(true);
    setError(null);

    try {
      const result = await register(data.name, data.email, data.password);

      if (result.message) {
        toast.success("OTP sent to your email.");
        navigate("/otp-verify", {
          state: {
            name: data.name,
            email: data.email,
            password: data.password,
          },
        });
      }
    } catch (submitError: any) {
      console.error("Registration error:", submitError);
      let errorMessage = "Registration failed. Please try again.";

      if (
        submitError.message?.includes("already registered") ||
        submitError.message?.includes("already been registered")
      ) {
        errorMessage = "This email is already registered. Please login instead.";
      } else if (
        submitError.message?.includes("Database error") ||
        submitError.message?.includes("database system")
      ) {
        errorMessage = "Service temporarily unavailable. Please try again in a moment.";
      } else if (submitError.message) {
        errorMessage = submitError.message;
      }

      if (isMounted.current) {
        setError(errorMessage);
        toast.error(errorMessage);
      }
    } finally {
      if (isMounted.current) {
        setIsLoading(false);
      }
    }
  };

  const handleGoogleSignup = async () => {
    try {
      if (!isMounted.current) return;
      setIsLoading(true);

      window.location.href = await startGoogleSignIn();
    } catch (googleError) {
      console.error("Google Sign-up Error:", googleError);
      if (isMounted.current) {
        toast.error(googleError instanceof Error && !(googleError instanceof TypeError) && googleError.message ? googleError.message : "Something went wrong with Google Sign-up");
      }
    } finally {
      if (isMounted.current) {
        setIsLoading(false);
      }
    }
  };

  return { form, onSubmit, handleGoogleSignup, isLoading, error };
}
