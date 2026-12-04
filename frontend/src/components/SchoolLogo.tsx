type SchoolLogoProps = {
  className?: string;
  decorative?: boolean;
};

export default function SchoolLogo({ className = 'h-12 w-auto', decorative = false }: SchoolLogoProps) {
  return (
    <img
      src="/logo.png"
      alt={decorative ? '' : 'Frannberry School'}
      className={`object-contain ${className}`}
    />
  );
}
