import { useState } from "react";
import { authClient } from "../client";

export type SignInWithEmailParams = {
  email: string;
  password: string;
};

export type SignUpWithEmailParams = {
  name: string;
  email: string;
  password: string;
};

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export const useEmailAuth = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clearError = () => {
    setError(null);
  };

  const signIn = async ({ email, password }: SignInWithEmailParams) => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !isValidEmail(normalizedEmail)) {
      const message = "Please enter a valid email address";
      setError(message);
      throw new Error(message);
    }

    if (!password) {
      const message = "Please enter your password";
      setError(message);
      throw new Error(message);
    }

    setIsLoading(true);
    setError(null);
    try {
      const result = await authClient.signIn.email({
        email: normalizedEmail,
        password,
      });

      if (result?.error) {
        const message = result.error.message || "Failed to sign in";
        setError(message);
        throw new Error(message);
      }

      await authClient.getSession();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to sign in";
      setError(message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const signUp = async ({ name, email, password }: SignUpWithEmailParams) => {
    const trimmedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();

    if (!trimmedName) {
      const message = "Please enter your name";
      setError(message);
      throw new Error(message);
    }

    if (!normalizedEmail || !isValidEmail(normalizedEmail)) {
      const message = "Please enter a valid email address";
      setError(message);
      throw new Error(message);
    }

    if (password.length < 8) {
      const message = "Password must be at least 8 characters";
      setError(message);
      throw new Error(message);
    }

    setIsLoading(true);
    setError(null);
    try {
      const result = await authClient.signUp.email({
        name: trimmedName,
        email: normalizedEmail,
        password,
      });

      if (result?.error) {
        const message = result.error.message || "Failed to create account";
        setError(message);
        throw new Error(message);
      }

      await authClient.getSession();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to create account";
      setError(message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  return {
    signIn,
    signUp,
    isLoading,
    error,
    clearError,
  };
};
