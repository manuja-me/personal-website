import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" fill="none">
  <defs>
    <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(235, 233, 226, 0.05)" stroke-width="1"/>
    </pattern>
    <style>
      .mono { font-family: 'JetBrains Mono', 'SFMono-Regular', Consolas, Menlo, monospace; }
      .sans { font-family: 'Cabinet Grotesk', 'General Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }
    </style>
  </defs>

  <!-- Background -->
  <rect width="1200" height="630" fill="#0b0c0b"/>
  <rect width="1200" height="630" fill="url(#grid)"/>

  <!-- Top Accent Border -->
  <rect x="0" y="0" width="1200" height="4" fill="#ff5b1f"/>

  <!-- Top Metadata Bar -->
  <line x1="60" y1="70" x2="1140" y2="70" stroke="rgba(235, 233, 226, 0.12)" stroke-width="1"/>
  
  <rect x="60" y="38" width="18" height="18" rx="4" fill="#0b0c0b" stroke="#ff5b1f" stroke-width="1.5"/>
  <circle cx="69" cy="47" r="3" fill="#ff5b1f"/>
  <text x="90" y="52" fill="#ebe9e2" font-size="12" font-weight="700" letter-spacing="1.5" class="mono">MANUJA.DEV // SYSTEMS &amp; WEB ENGINEERING</text>
  
  <circle cx="950" cy="47" r="4" fill="#ff5b1f"/>
  <text x="965" y="52" fill="#a3a199" font-size="12" font-weight="600" letter-spacing="1" class="mono">ACTIVE WORKSTATION</text>
  <text x="1140" y="52" fill="#75736c" font-size="12" font-weight="600" letter-spacing="1" text-anchor="end" class="mono">UTC+05:30</text>

  <!-- Section index tag -->
  <text x="60" y="145" fill="#ff5b1f" font-size="13" font-weight="700" letter-spacing="2" class="mono">// LINUX SYSTEMS ENGINEER &amp; FULL-STACK DEVELOPER</text>

  <!-- Main Headline Typography -->
  <text x="60" y="235" fill="#ebe9e2" font-size="82" font-weight="900" letter-spacing="-3" class="sans">MANUJA</text>
  <text x="60" y="320" fill="#ff5b1f" font-size="82" font-weight="900" letter-spacing="-3" class="sans">MEDHANKARA</text>

  <!-- Subtitle statement -->
  <text x="60" y="380" fill="#ebe9e2" font-size="20" font-weight="500" class="sans">Engineering resilient Linux systems and high-speed web software.</text>
  <text x="60" y="410" fill="#a3a199" font-size="16" font-weight="400" class="sans">Arch &amp; Debian Infrastructure · TypeScript &amp; Astro · Low-Overhead Rust Tooling · CIS Security Hardening</text>

  <!-- 3 Pillar Capability Cards -->
  <!-- Card 1 -->
  <rect x="60" y="455" width="340" height="110" rx="6" fill="#121312" stroke="rgba(235, 233, 226, 0.12)" stroke-width="1"/>
  <rect x="60" y="455" width="3" height="110" fill="#ff5b1f"/>
  <text x="80" y="485" fill="#ff5b1f" font-size="11" font-weight="700" letter-spacing="1.5" class="mono">01 // SYSTEMS</text>
  <text x="80" y="510" fill="#ebe9e2" font-size="15" font-weight="700" class="sans">Linux &amp; Kernel sysfs</text>
  <text x="80" y="535" fill="#a3a199" font-size="12" class="mono">Arch · Debian · systemd · sysctl</text>

  <!-- Card 2 -->
  <rect x="430" y="455" width="340" height="110" rx="6" fill="#121312" stroke="rgba(235, 233, 226, 0.12)" stroke-width="1"/>
  <rect x="430" y="455" width="3" height="110" fill="#ff5b1f"/>
  <text x="450" y="485" fill="#ff5b1f" font-size="11" font-weight="700" letter-spacing="1.5" class="mono">02 // WEB APPS</text>
  <text x="450" y="510" fill="#ebe9e2" font-size="15" font-weight="700" class="sans">Astro, Next.js &amp; Svelte</text>
  <text x="450" y="535" fill="#a3a199" font-size="12" class="mono">TypeScript · Tailwind · Motion UI</text>

  <!-- Card 3 -->
  <rect x="800" y="455" width="340" height="110" rx="6" fill="#121312" stroke="rgba(235, 233, 226, 0.12)" stroke-width="1"/>
  <rect x="800" y="455" width="3" height="110" fill="#ff5b1f"/>
  <text x="820" y="485" fill="#ff5b1f" font-size="11" font-weight="700" letter-spacing="1.5" class="mono">03 // TOOLING &amp; SEC</text>
  <text x="820" y="510" fill="#ebe9e2" font-size="15" font-weight="700" class="sans">Rust &amp; Tauri Tooling</text>
  <text x="820" y="535" fill="#a3a199" font-size="12" class="mono">G-Helper Linux · VulnRadar · CIS</text>

  <!-- Bottom Details -->
  <line x1="60" y1="590" x2="1140" y2="590" stroke="rgba(235, 233, 226, 0.12)" stroke-width="1"/>
  <text x="60" y="612" fill="#75736c" font-size="11" font-weight="600" letter-spacing="1.5" class="mono">CANONICAL: HTTPS://MANUJA.DEV</text>
  <text x="1140" y="612" fill="#75736c" font-size="11" font-weight="600" letter-spacing="1" text-anchor="end" class="mono">KAIRO CINEMATIC AESTHETICS // PGP: 0x4E5AB5C</text>
</svg>
`;

async function generate() {
  const publicDir = path.resolve('./public');
  const svgPath = path.join(publicDir, 'og-image.svg');
  const pngPath = path.join(publicDir, 'og-image.png');

  fs.writeFileSync(svgPath, svg, 'utf-8');
  console.log('✓ Written public/og-image.svg');

  await sharp(Buffer.from(svg))
    .png({ quality: 95 })
    .toFile(pngPath);
  console.log('✓ Generated public/og-image.png (1200x630)');
}

generate().catch(console.error);
