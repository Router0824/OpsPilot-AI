import Image from "next/image";

export function Logo() {
  return (
    <span className="brand">
      <Image className="brand-mark" src="/brand/opspilot-mark.png" alt="" width={38} height={38} />
      <span>OpsPilot <small>AI</small></span>
    </span>
  );
}

