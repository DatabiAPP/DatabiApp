import Image from 'next/image';

interface LoginBackgroundProps {
  hidePanel?: boolean;
}

export default function LoginBackground({ hidePanel = false }: LoginBackgroundProps) {
  return (
    <>
      <div className="fixed inset-0 -z-10">
        <Image
          src="/loginbg.svg"
          alt="Login background"
          fill
          className="object-cover"
          priority
          aria-hidden="true"
        />
      </div>

      {!hidePanel && (
        <div className="hidden md:flex w-[40%] min-h-screen flex-col items-center justify-center backdrop-blur-2xl shadow-[0_0_100px_rgba(0,0,0,0.8)]  border-r border-white/2">
          <div className="flex flex-col items-center gap-6">
            <Image
              src="/databilogo.svg"
              className="select-none"
              alt="Databi logo"
              width={220}
              height={200}
              priority
            />
          </div>
        </div>
      )}
    </>
  );
}
