import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { useReducedMotion } from "motion/react";
import {
  Activity, ArrowUpRight, BarChart3, FileCheck2, FileText, Globe2,
  Layers3, Link2, QrCode, ScanLine, ShieldCheck, Sparkles, Zap,
} from "lucide-react";

export interface OrbitCardsHeroProps {
  locale?: "ar" | "en";
  className?: string;
  /** Seconds for one complete orbit. */
  ringSeconds?: number;
}

const panels = [
  { icon: QrCode, title: "Dynamic QR", ar: "رمز QR ديناميكي", note: "One code. Endless updates.", arNote: "رمز واحد، تحديثات مستمرة", tone: "gold" },
  { icon: FileText, title: "PDF hosting", ar: "استضافة PDF", note: "Your files stay online.", arNote: "ملفاتك تبقى متاحة", tone: "blue" },
  { icon: ScanLine, title: "Smart scans", ar: "المسح الذكي", note: "Track every interaction.", arNote: "تابع كل عملية مسح", tone: "violet" },
  { icon: Link2, title: "Smart links", ar: "روابط ذكية", note: "One destination. Many uses.", arNote: "وجهة واحدة واستخدامات متعددة", tone: "mint" },
  { icon: ShieldCheck, title: "Secure access", ar: "وصول آمن", note: "Control your content.", arNote: "تحكم بمحتواك", tone: "gold" },
  { icon: BarChart3, title: "Live analytics", ar: "تحليلات مباشرة", note: "Understand your audience.", arNote: "افهم جمهورك", tone: "blue" },
  { icon: Globe2, title: "Everywhere", ar: "في كل مكان", note: "Works on any device.", arNote: "يعمل على كل الأجهزة", tone: "violet" },
  { icon: FileCheck2, title: "Always active", ar: "متاح دائماً", note: "Keep shared links alive.", arNote: "روابطك تبقى فعالة", tone: "mint" },
];

export function OrbitCardsHero({ locale = "ar", className = "", ringSeconds = 48 }: OrbitCardsHeroProps) {
  const isAr = locale === "ar";
  const rootRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();

  useLayoutEffect(() => {
    const root = rootRef.current;
    const ring = ringRef.current;
    if (!root || !ring) return;
    const resize = () => root.style.setProperty("--orbit-scale", String(root.clientWidth / 1440));
    const observer = new ResizeObserver(resize);
    observer.observe(root);
    resize();

    if (reduceMotion) return () => observer.disconnect();
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const angle = ((now - start) / 1000) * (360 / Math.max(12, ringSeconds));
      ring.style.transform = `rotateY(${angle}deg) rotateX(-7deg)`;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [reduceMotion, ringSeconds]);

  return (
    <section
      ref={rootRef}
      dir={isAr ? "rtl" : "ltr"}
      className={`mrf-orbit relative isolate w-full overflow-hidden rounded-[26px] ${className}`}
      aria-label={isAr ? "منظومة MRF-QR التفاعلية" : "MRF-QR interactive product showcase"}
    >
      <style>{STYLES}</style>
      <div className="orbit-stage">
        <div className="orbit-grid" />
        <div className="orbit-glow orbit-glow-a" />
        <div className="orbit-glow orbit-glow-b" />

        <div className="orbit-topline">
          <div className="orbit-brand"><span className="orbit-brand-mark"><QrCode /></span><b>MRF<span>-QR</span></b></div>
          <div className="orbit-live"><i />{isAr ? "منظومة رقمية متصلة" : "CONNECTED DIGITAL PLATFORM"}</div>
        </div>

        <div className="orbit-copy">
          <div className="orbit-kicker"><Sparkles />{isAr ? "منصة واحدة. إمكانيات بلا حدود." : "ONE PLATFORM. MORE POSSIBILITIES."}</div>
          <h2>{isAr ? <>كل ملفاتك وروابطك،<br /><em>تتحرك بذكاء.</em></> : <>Your content,<br /><em>in constant motion.</em></>}</h2>
          <p>{isAr ? "حوّل ملفات PDF إلى رموز QR ديناميكية، وشاركها وتابع أداءها من مكان واحد." : "Turn PDFs into dynamic QR experiences. Share, update and measure everything from one place."}</p>
          <div className="orbit-pills">
            <span><Zap />{isAr ? "فوري" : "Instant"}</span>
            <span><ShieldCheck />{isAr ? "موثوق" : "Reliable"}</span>
            <span><Activity />{isAr ? "تحليلات" : "Analytics"}</span>
          </div>
        </div>

        <div className="orbit-scene" aria-hidden="true">
          <div className="orbit-halo orbit-halo-one" />
          <div className="orbit-halo orbit-halo-two" />
          <div className="orbit-ring-plane"><div className="orbit-ring" ref={ringRef}>
            {panels.map((panel, index) => {
              const Icon = panel.icon;
              const angle = index * (360 / panels.length);
              const style = { transform: `translate(-50%, -50%) rotateY(${angle}deg) translateZ(242px)` } as CSSProperties;
              return (
                <div className={`orbit-panel tone-${panel.tone}`} style={style} key={panel.title}>
                  <div className="orbit-panel-top"><span><Icon /></span><small>0{index + 1}</small></div>
                  <b>{isAr ? panel.ar : panel.title}</b>
                  <p>{isAr ? panel.arNote : panel.note}</p>
                  <div className="orbit-panel-line" />
                </div>
              );
            })}
          </div></div>
          <div className="orbit-core">
            <div className="orbit-core-inner">
              <div className="orbit-core-icon"><QrCode /></div>
              <b>MRF-QR</b>
              <small>DYNAMIC CONTENT</small>
            </div>
          </div>
          <div className="orbit-float orbit-float-left">
            <div className="orbit-float-icon"><FileText /></div>
            <div><b>PDF → QR</b><small>{isAr ? "تحويل فوري" : "INSTANT CONVERSION"}</small></div>
            <span className="orbit-float-check">✓</span>
          </div>
          <div className="orbit-float orbit-float-right">
            <div className="orbit-bars"><i /><i /><i /><i /><i /><i /></div>
            <div><b>{isAr ? "نشاط مباشر" : "LIVE ACTIVITY"}</b><small>{isAr ? "تفاعل قابل للقياس" : "MEASURABLE ENGAGEMENT"}</small></div>
          </div>
          <div className="orbit-orbit-dot orbit-dot-a" />
          <div className="orbit-orbit-dot orbit-dot-b" />
        </div>

        <div className="orbit-bottom">
          <span><Layers3 />{isAr ? "ملفات وروابط في نظام واحد" : "FILES & LINKS. ONE ECOSYSTEM."}</span>
          <span className="orbit-bottom-right">{isAr ? "مصمم للأعمال الحديثة" : "BUILT FOR MODERN BUSINESS"} <ArrowUpRight /></span>
        </div>
      </div>
    </section>
  );
}

const STYLES = `
.mrf-orbit{height:auto;aspect-ratio:1440/810;background:#0b1020;color:#f7f8ff;isolation:isolate}
.mrf-orbit *{box-sizing:border-box}
.orbit-stage{position:absolute;inset:0;width:1440px;height:810px;overflow:hidden;transform:scale(var(--orbit-scale,1));transform-origin:top left;background:radial-gradient(ellipse at 72% 57%,#26366b 0%,#151d3b 29%,#0b1020 68%)}
.orbit-grid{position:absolute;inset:0;opacity:.15;background-image:linear-gradient(rgba(190,203,255,.16) 1px,transparent 1px),linear-gradient(90deg,rgba(190,203,255,.16) 1px,transparent 1px);background-size:48px 48px;mask-image:linear-gradient(90deg,transparent,#000 45%,#000)}
.orbit-glow{position:absolute;border-radius:50%;filter:blur(3px);pointer-events:none}
.orbit-glow-a{width:660px;height:660px;right:65px;top:80px;background:radial-gradient(circle,rgba(85,107,231,.25),transparent 68%);animation:orbit-breathe 7s ease-in-out infinite}
.orbit-glow-b{width:360px;height:360px;left:170px;bottom:-160px;background:radial-gradient(circle,rgba(214,174,91,.14),transparent 70%);animation:orbit-breathe 9s ease-in-out infinite reverse}
.orbit-topline{position:absolute;z-index:5;left:70px;right:70px;top:38px;display:flex;align-items:center;justify-content:space-between}
.orbit-brand{display:flex;align-items:center;gap:12px;font-size:21px;letter-spacing:.06em}.orbit-brand b span{color:#d8b46c}
.orbit-brand-mark{width:36px;height:36px;display:grid;place-items:center;border-radius:11px;background:linear-gradient(145deg,#f0d69a,#b88c43);color:#11182b;box-shadow:0 7px 25px #d5aa5833}.orbit-brand-mark svg{width:21px}
.orbit-live{display:flex;align-items:center;gap:10px;color:#9ca9d0;font-size:10px;letter-spacing:.17em}.orbit-live i{width:7px;height:7px;border-radius:50%;background:#72e2b0;box-shadow:0 0 13px #72e2b0;animation:orbit-pulse 1.8s infinite}
.orbit-copy{position:absolute;z-index:4;left:82px;top:185px;width:490px;text-align:left}
[dir=rtl] .orbit-copy{text-align:right}
.orbit-kicker{display:flex;align-items:center;gap:9px;color:#d9b76f;font-size:12px;letter-spacing:.1em;font-weight:700}.orbit-kicker svg{width:16px}
.orbit-copy h2{margin:24px 0 18px;font-size:57px;line-height:1.16;letter-spacing:-.055em;font-weight:700;color:#f8f8ff}.orbit-copy h2 em{font-style:normal;background:linear-gradient(90deg,#f0d79f,#b6c4ff 75%);background-clip:text;color:transparent}
.orbit-copy p{max-width:430px;color:#aab4d2;font-size:17px;line-height:1.9}
.orbit-pills{display:flex;gap:10px;margin-top:27px}.orbit-pills span{display:flex;align-items:center;gap:7px;padding:9px 13px;border:1px solid #ffffff20;border-radius:30px;background:#ffffff08;color:#d9def2;font-size:12px}.orbit-pills svg{width:14px;height:14px;color:#d9b76f}
.orbit-scene{position:absolute;right:-15px;top:115px;width:810px;height:620px;perspective:1350px;perspective-origin:50% 48%}
.orbit-halo{position:absolute;left:50%;top:50%;border:1px solid #9daeff35;border-radius:50%;transform:translate(-50%,-50%) rotateX(68deg)}
.orbit-halo-one{width:590px;height:590px;box-shadow:0 0 50px #697eea12,inset 0 0 40px #697eea0c;animation:orbit-halo 18s linear infinite}
.orbit-halo-two{width:710px;height:710px;border-style:dashed;border-color:#d5b66b2a;animation:orbit-halo 32s linear infinite reverse}
.orbit-ring-plane{position:absolute;left:50%;top:50%;width:0;height:0;transform-style:preserve-3d;transform:rotateX(-7deg)}
.orbit-ring{position:absolute;left:0;top:0;transform-style:preserve-3d;will-change:transform}
.orbit-panel{position:absolute;left:0;top:0;width:184px;height:142px;margin:0;border-radius:18px;padding:17px 18px;background:linear-gradient(145deg,#ffffffed,#e9edffdf);border:1px solid #ffffffa8;color:#19213c;box-shadow:0 20px 55px #03071888,inset 0 1px #fff;backface-visibility:hidden;overflow:hidden}
.orbit-panel:after{content:"";position:absolute;inset:0;background:linear-gradient(120deg,transparent 25%,#fff9 48%,transparent 70%);transform:translateX(-130%);animation:orbit-shine 6s ease-in-out infinite}
.orbit-panel-top{display:flex;align-items:center;justify-content:space-between}.orbit-panel-top span{display:grid;place-items:center;width:35px;height:35px;border-radius:11px;background:#5368c91a;color:#5368c9}.orbit-panel-top svg{width:19px}.orbit-panel-top small{font-size:10px;color:#929bb6;letter-spacing:.1em}.orbit-panel b{display:block;margin-top:15px;font-size:17px;font-weight:750;letter-spacing:-.025em}.orbit-panel p{margin-top:5px;font-size:10px;color:#727d9a;white-space:nowrap}
.tone-gold .orbit-panel-top span{background:#d4a94d22;color:#a77c2f}.tone-violet .orbit-panel-top span{background:#8c6cdb22;color:#7953c6}.tone-mint .orbit-panel-top span{background:#34ad8b22;color:#23866d}
.orbit-panel-line{position:absolute;left:18px;bottom:14px;width:55px;height:3px;border-radius:3px;background:linear-gradient(90deg,#5368c9,#a8b7ff)}
.orbit-core{position:absolute;left:50%;top:50%;width:250px;height:250px;transform:translate(-50%,-50%);border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle,#ffffff14 0 46%,#91a4ff15 47% 58%,transparent 59%);box-shadow:0 0 90px #7489ff2a;animation:orbit-core-float 6s ease-in-out infinite}
.orbit-core:before,.orbit-core:after{content:"";position:absolute;inset:16px;border-radius:50%;border:1px solid #b8c6ff66;animation:orbit-core-spin 16s linear infinite}.orbit-core:after{inset:0;border-style:dashed;border-color:#d8b66a77;animation-direction:reverse;animation-duration:26s}
.orbit-core-inner{width:142px;height:142px;border-radius:38px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:linear-gradient(145deg,#26365f,#111a34);border:1px solid #ffffff38;box-shadow:0 22px 65px #020614aa,inset 0 1px #ffffff40;transform:rotate(-8deg)}
.orbit-core-icon{width:54px;height:54px;border-radius:17px;display:grid;place-items:center;background:linear-gradient(145deg,#f2dba7,#bb914b);color:#11182b;box-shadow:0 8px 25px #d8b66b55}.orbit-core-icon svg{width:32px;height:32px}
.orbit-core-inner b{margin-top:8px;font-size:16px;letter-spacing:.13em}.orbit-core-inner small{margin-top:3px;font-size:7px;letter-spacing:.18em;color:#d8b66b}
.orbit-float{position:absolute;z-index:4;display:flex;align-items:center;gap:12px;padding:14px 17px;border:1px solid #ffffff42;border-radius:17px;background:linear-gradient(140deg,#ffffffed,#e7eaffdf);color:#17203b;box-shadow:0 22px 55px #02071877;backdrop-filter:blur(16px);animation:orbit-card-float 6s ease-in-out infinite}
.orbit-float-left{left:20px;top:120px;transform:rotate(-7deg)}.orbit-float-right{right:2px;bottom:100px;animation-delay:-2.4s;transform:rotate(6deg)}
.orbit-float-icon{width:39px;height:39px;border-radius:12px;display:grid;place-items:center;background:#5368c91c;color:#5368c9}.orbit-float-icon svg{width:20px}.orbit-float b{display:block;font-size:12px}.orbit-float small{display:block;margin-top:4px;font-size:8px;letter-spacing:.08em;color:#8790a9}
.orbit-float-check{display:grid;place-items:center;width:21px;height:21px;border-radius:50%;background:#d8f7e9;color:#238a63;font-size:12px}
.orbit-bars{height:34px;display:flex;align-items:end;gap:4px}.orbit-bars i{width:5px;border-radius:5px;background:linear-gradient(#7c8cf1,#4e60c3);animation:orbit-bar 1.1s ease-in-out infinite alternate}.orbit-bars i:nth-child(1){height:35%;animation-delay:-.4s}.orbit-bars i:nth-child(2){height:65%;animation-delay:-.1s}.orbit-bars i:nth-child(3){height:48%;animation-delay:-.6s}.orbit-bars i:nth-child(4){height:90%;animation-delay:-.2s}.orbit-bars i:nth-child(5){height:58%;animation-delay:-.8s}.orbit-bars i:nth-child(6){height:78%;animation-delay:-.3s}
.orbit-orbit-dot{position:absolute;width:10px;height:10px;border-radius:50%;background:#e7c77f;box-shadow:0 0 24px #e7c77f;animation:orbit-dot 7s linear infinite}.orbit-dot-a{left:50%;top:4%;}.orbit-dot-b{right:8%;bottom:13%;width:6px;height:6px;background:#8d9eff;box-shadow:0 0 20px #8d9eff;animation-direction:reverse}
.orbit-bottom{position:absolute;z-index:5;left:70px;right:70px;bottom:30px;display:flex;justify-content:space-between;color:#8592b8;font-size:10px;letter-spacing:.12em}.orbit-bottom span{display:flex;align-items:center;gap:8px}.orbit-bottom svg{width:14px;color:#d9b76f}
@keyframes orbit-breathe{0%,100%{transform:scale(.92);opacity:.65}50%{transform:scale(1.08);opacity:1}}
@keyframes orbit-pulse{0%,100%{opacity:.5;box-shadow:0 0 0 0 #72e2b066}50%{opacity:1;box-shadow:0 0 0 7px #72e2b000}}
@keyframes orbit-halo{to{transform:translate(-50%,-50%) rotateX(68deg) rotateZ(360deg)}}\n@keyframes orbit-core-spin{to{transform:rotateZ(360deg)}}
@keyframes orbit-shine{0%,65%,100%{transform:translateX(-130%)}82%{transform:translateX(130%)}}
@keyframes orbit-core-float{0%,100%{translate:0 0}50%{translate:0 -12px}}
@keyframes orbit-card-float{0%,100%{translate:0 0}50%{translate:0 -13px}}
@keyframes orbit-bar{to{height:15%}}
@keyframes orbit-dot{to{transform:rotate(360deg) translateX(290px) rotate(-360deg)}}
@media(max-width:700px){.orbit-stage{transform:scale(var(--orbit-scale,1));}.orbit-copy{left:60px;top:155px;width:540px}.orbit-copy h2{font-size:49px}.orbit-copy p{font-size:15px}.orbit-scene{right:-210px;top:175px;transform:scale(.82);transform-origin:top right}.orbit-bottom{left:55px;right:55px}.orbit-live{font-size:8px}}
@media(prefers-reduced-motion:reduce){.mrf-orbit *,.mrf-orbit *:before,.mrf-orbit *:after{animation:none!important;transition:none!important}}
`;
