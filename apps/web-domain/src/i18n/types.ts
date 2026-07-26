type StoryStep = {
  index: string;
  label: string;
  title: string;
  body: string;
};

export type Dictionary = {
  metadata: {
    title: string;
    description: string;
  };
  nav: {
    product: string;
    experience: string;
    system: string;
    company: string;
    cta: string;
    languageLabel: string;
  };
  hero: {
    eyebrow: string;
    title: string;
    line2: string;
    body: string;
    explore: string;
    scrollHint: string;
  };
  manifesto: {
    eyebrow: string;
    prefix: string;
    focus: string;
    suffix: string;
    body: string;
  };
  story: {
    eyebrow: string;
    title: string;
    body: string;
    steps: [StoryStep, StoryStep, StoryStep];
  };
  flow: {
    eyebrow: string;
    title: string;
    body: string;
    hint: string;
    play: string;
    pause: string;
    words: [string, string, string, string, string];
  };
  film: {
    eyebrow: string;
    title: string;
    body: string;
    play: string;
    pause: string;
  };
  system: {
    eyebrow: string;
    title: string;
    body: string;
    items: [
      { tag: string; title: string; body: string },
      { tag: string; title: string; body: string },
      { tag: string; title: string; body: string }
    ];
  };
  company: {
    eyebrow: string;
    title: string;
    body: string;
    principles: [string, string, string];
  };
  final: {
    title: string;
    body: string;
    cta: string;
  };
  footer: {
    note: string;
    rights: string;
  };
  a11y: {
    skipToContent: string;
    openMenu: string;
    closeMenu: string;
    menuLabel: string;
    closeLabel: string;
    primaryNavigation: string;
    heroIssueLabel: string;
    filmLabel: string;
    screenshotAlt: [string, string, string];
  };
};
