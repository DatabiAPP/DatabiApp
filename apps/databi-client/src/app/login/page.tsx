'use client';

import { useEffect, useState } from 'react';
import LoginBackground from '@/components/login/LoginBackground';
import LoginForm from '@/components/login/LoginForm';
import RegisterForm from '@/components/login/RegisterForm';
import ForgotPasswordForm from '@/components/login/ForgotPasswordForm';

export default function LoginPage() {
  const [showRegister, setShowRegister] = useState(false);
  const [forgot, setForgot] = useState<{ email: string } | null>(null);

  useEffect(() => {
    const url = new URL(window.location.href);
    // Un enlace de restablecimiento vencido manda aquí para pedir uno nuevo.
    if (url.searchParams.get('recover') === '1') {
      setForgot({ email: '' });
      url.searchParams.delete('recover');
      window.history.replaceState({}, document.title, `${url.pathname}${url.search}${url.hash}`);
    }
    const hadCredentials = url.searchParams.has('email') || url.searchParams.has('password');

    if (!hadCredentials) return;

    url.searchParams.delete('email');
    url.searchParams.delete('password');
    window.history.replaceState({}, document.title, `${url.pathname}${url.search}${url.hash}`);
  }, []);

  if (showRegister) {
    return (
      <main className="flex min-h-screen">
        <LoginBackground />
        <RegisterForm onBack={() => setShowRegister(false)} />
      </main>
    );
  }

  if (forgot) {
    return (
      <main className="flex min-h-screen">
        <LoginBackground />
        <div className="flex flex-1 items-center justify-center">
          <ForgotPasswordForm initialEmail={forgot.email} onBack={() => setForgot(null)} />
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen">
      <LoginBackground />
      <div className="flex flex-1 items-center justify-center">
        <LoginForm
          onCreateAccount={() => setShowRegister(true)}
          onForgotPassword={(email) => setForgot({ email })}
        />
      </div>
    </main>
  );
}
