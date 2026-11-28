interface ImportMetaHot {
  on(event: string, cb: (data: unknown) => void): void;
}

interface ImportMeta {
  readonly hot?: ImportMetaHot;
}
