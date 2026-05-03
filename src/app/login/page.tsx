'use client';

import { useState } from 'react';
import LoginBackground from '@/components/login/LoginBackground';
import LoginForm from '@/components/login/LoginForm';
import RegisterForm from '@/components/login/RegisterForm';

export default function LoginPage() {
  const [showRegister, setShowRegister] = useState(false);

  if (showRegister) {
    return (
      <main className="flex min-h-screen">
        <LoginBackground />
        <RegisterForm onBack={() => setShowRegister(false)} />
      </main>
    );
  }

  return (
    <main className="flex min-h-screen">
      <LoginBackground />
      <div className="flex flex-1 items-center justify-center">
        <LoginForm onCreateAccount={() => setShowRegister(true)} />
      </div>
    </main>
  );
}
