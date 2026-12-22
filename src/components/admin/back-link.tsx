import Link from "next/link";
import { ArrowLeftIcon } from "@/components/icons";

export function BackLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="text-accent hover:text-accent-dark flex w-fit items-center gap-1 py-1.5 text-[13px] font-medium"
    >
      <ArrowLeftIcon className="size-3.5" />
      {children}
    </Link>
  );
}
