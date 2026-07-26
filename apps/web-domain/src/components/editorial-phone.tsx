import { Bookmark, ChevronLeft, Heart, MoreHorizontal, Share2 } from "lucide-react";

type EditorialPhoneProps = {
  alt: string;
  className?: string;
  compact?: boolean;
  mode: "discover" | "reveal" | "confirm";
  photo?: "motion" | "purple";
  priority?: boolean;
};

const photoSources = {
  motion: "/editorial/fashion-motion.jpg",
  purple: "/editorial/fashion-purple.jpg"
} as const;

export function EditorialPhone({
  alt,
  className = "",
  compact = false,
  mode,
  photo = "motion",
  priority = false
}: EditorialPhoneProps) {
  return (
    <figure
      className={`editorial-phone editorial-phone--${mode} ${
        compact ? "editorial-phone--compact" : ""
      } ${className}`}
    >
      <div className="editorial-phone__screen">
        <img
          className="media-cover"
          src={photoSources[photo]}
          alt=""
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : "auto"}
          decoding="async"
        />
        <div className="editorial-phone__shade" aria-hidden="true" />

        <div className="editorial-phone__status" aria-hidden="true">
          <span>11:40</span>
          <span>5G&nbsp;&nbsp;●</span>
        </div>

        <div className="editorial-phone__top" aria-hidden="true">
          <span>
            <ChevronLeft size={15} strokeWidth={1.5} />
          </span>
          <span>
            <MoreHorizontal size={15} strokeWidth={1.5} />
          </span>
        </div>

        {mode === "reveal" ? (
          <div className="editorial-phone__stickers" aria-hidden="true">
            <span className="product-sticker product-sticker--pick">
              <b>S</b>
              PICK
            </span>
            <span className="product-sticker product-sticker--check">
              SHOPLY <i />
              CHECK
            </span>
            <span className="product-sticker product-sticker--link">
              <b>S</b>
              LINK
            </span>
          </div>
        ) : null}

        <div className="editorial-phone__actions" aria-hidden="true">
          <Heart />
          <Bookmark />
          <Share2 />
        </div>

        <div className="editorial-phone__caption" aria-hidden="true">
          <span>JAE / SEOUL</span>
          <strong>Still my favorite.</strong>
          <small>Atelier 17 · ₩63,900</small>
        </div>

        {mode === "confirm" ? (
          <div className="editorial-phone__sheet" aria-hidden="true">
            <span className="editorial-phone__handle" />
            <small>OUTBOUND LINK</small>
            <strong>Continue to Atelier 17?</strong>
            <p>Product, seller and destination are checked before you leave.</p>
            <dl>
              <div>
                <dt>Merchant</dt>
                <dd>Atelier 17</dd>
              </div>
              <div>
                <dt>Domain</dt>
                <dd>atelier17.example</dd>
              </div>
            </dl>
            <div className="editorial-phone__sheet-actions">
              <span>Stay</span>
              <span>Continue</span>
            </div>
          </div>
        ) : null}
      </div>
      <figcaption className="sr-only">{alt}</figcaption>
    </figure>
  );
}
