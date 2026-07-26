import { defaultLocale, type Locale } from "@/i18n/config";

const copy: Record<Locale, { body: string; cta: string }> = {
  ko: {
    body: "요청하신 페이지를 찾을 수 없습니다.",
    cta: "Shoply로 돌아가기"
  },
  en: {
    body: "We could not find that page.",
    cta: "Go to Shoply"
  },
  ja: {
    body: "お探しのページが見つかりませんでした。",
    cta: "Shoplyへ戻る"
  }
};

type NotFoundPageProps = {
  locale?: Locale;
};

export function NotFoundPage({ locale = defaultLocale }: NotFoundPageProps) {
  return (
    <main className="not-found">
      <img
        src="/brand/shoply-wordmark-primary.svg"
        alt="Shoply"
        width={360}
        height={80}
      />
      <p>{copy[locale].body}</p>
      <a href={`/${locale}`}>{copy[locale].cta}</a>
    </main>
  );
}
