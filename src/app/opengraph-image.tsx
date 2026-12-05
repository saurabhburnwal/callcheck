import { ImageResponse } from 'next/og';

export const alt = 'CallCheck — Check a suspicious police call before you send money';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function SocialPreview() {
  return new ImageResponse(
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: '#faf9f5', color: '#18372e', padding: 80, justifyContent: 'space-between', borderLeft: '22px solid #24654f' }}>
      <div style={{ fontSize: 48, color: '#24654f' }}>CallCheck</div>
      <div style={{ display: 'flex', maxWidth: 960, fontSize: 80, lineHeight: 1.1 }}>Worried about a call from the police?</div>
      <div style={{ fontSize: 36 }}>Check the warning signs before you send money.</div>
    </div>,
    size,
  );
}
