import LoginBackground from '@/components/login/LoginBackground';
import BusinessSelectorForm from '@/components/login/BusinessSelectorForm';

export default function SelectBusinessPage() {
  return (
    <main className="flex min-h-screen">
      <LoginBackground />
      <BusinessSelectorForm />
    </main>
  );
}
