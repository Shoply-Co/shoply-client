import type { Dictionary } from "@/i18n/types";

type PurpleRevealProps = {
  copy: Dictionary["manifesto"];
};

export function PurpleReveal({ copy }: PurpleRevealProps) {
  const suffixSpacer = /^[A-Za-z]/.test(copy.suffix) ? " " : "";
  const text = (
    <>
      {copy.prefix}
      <em>{copy.focus}</em>
      {suffixSpacer}
      {copy.suffix}
    </>
  );

  return (
    <section className="manifesto" id="experience">
      <div className="section-shell manifesto__inner">
        <div className="manifesto__label">
          <p className="eyebrow eyebrow--dark">{copy.eyebrow}</p>
          <span aria-hidden="true">02 / WHY REVIEWS</span>
        </div>
        <div className="manifesto__layout">
          <div className="manifesto__statement">
            <h2>{text}</h2>
          </div>
          <p className="manifesto__body">{copy.body}</p>
        </div>
      </div>
    </section>
  );
}
