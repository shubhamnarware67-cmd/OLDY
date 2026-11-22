interface LogoProps {
  className?: string;
  showWordmark?: boolean;
  variant?: 'default' | 'light';
}

export function Logo({ className = 'h-10 w-auto max-w-[160px]', variant = 'default' }: LogoProps) {
  const surface = variant === 'light' ? 'rounded-md bg-white px-2 py-1' : '';

  return (
    <span className={`inline-flex items-center ${surface}`}>
      <img
        src="/oldy-logo.png"
        alt="OLDY — Buy and Sell Marketplace"
        className={`${className} object-contain`}
        draggable={false}
      />
    </span>
  );
}
