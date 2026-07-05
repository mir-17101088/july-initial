import {
  FacebookLogo,
  YoutubeLogo,
  InstagramLogo,
  PinterestLogo,
  XLogo,
} from "@phosphor-icons/react";

export default function Footer() {
  return (
    <footer
      style={{
        borderTop: "1px solid rgba(244, 241, 234, 0.08)",
        padding: "48px clamp(16px, 4vw, 72px) 64px",
        background: "rgba(10, 10, 11, 0.6)",
        backdropFilter: "blur(12px)",
        maxWidth: 1600,
        margin: "0 auto",
        display: "flex",
        flexDirection: "column",
        gap: 32,
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "row",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 32,
        }}
      >
        {/* Left Section: Logo & Copyright */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 640 }}>
          <a
            href="https://www.thedailystar.net/"
            target="_blank"
            rel="noopener noreferrer"
            style={{ display: "inline-block", alignSelf: "flex-start" }}
          >
            <img
              src="/logo.svg"
              alt="The Daily Star"
              style={{
                height: 28,
                width: "auto",
                filter: "brightness(0) invert(0.92)",
                opacity: 0.9,
                transition: "opacity 160ms var(--ease-out)",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.opacity = "1";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.opacity = "0.9";
              }}
            />
          </a>
          <p
            style={{
              fontSize: 12,
              lineHeight: 1.6,
              color: "var(--bone-600)",
              margin: 0,
            }}
          >
            Copyright: Any unauthorized use or reproduction of The Daily Star content for commercial
            purposes is strictly prohibited and constitutes copyright infringement liable to legal
            action.
          </p>
        </div>

        {/* Right Section: Social Media Logos */}
        <div
          style={{
            display: "flex",
            gap: 16,
            alignItems: "center",
          }}
        >
          {[
            {
              icon: <FacebookLogo size={24} weight="fill" />,
              url: "https://www.facebook.com/DailyStarNews/",
              label: "Facebook",
            },
            {
              icon: <YoutubeLogo size={24} weight="fill" />,
              url: "https://www.youtube.com/channel/UCKSJ5rTXq-pYgAmAOhVS_zQ",
              label: "YouTube",
            },
            {
              icon: <XLogo size={24} weight="fill" />,
              url: "https://x.com/dailystarnews",
              label: "X (formerly Twitter)",
            },
            {
              icon: <PinterestLogo size={24} weight="fill" />,
              url: "https://www.pinterest.com/thedailystar/",
              label: "Pinterest",
            },
            {
              icon: <InstagramLogo size={24} weight="fill" />,
              url: "https://www.instagram.com/dailystar_bd/",
              label: "Instagram",
            },
          ].map((social, i) => (
            <a
              key={i}
              href={social.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={social.label}
              style={{
                color: "var(--bone-400)",
                display: "inline-flex",
                transition: "color 160ms var(--ease-out), transform 140ms var(--ease-out)",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.color = "var(--blood-400)";
                e.currentTarget.style.transform = "translateY(-2px)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.color = "var(--bone-400)";
                e.currentTarget.style.transform = "translateY(0)";
              }}
            >
              {social.icon}
            </a>
          ))}
        </div>
      </div>
    </footer>
  );
}
