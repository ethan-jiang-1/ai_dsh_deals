interface Window {
  __ModuleLoader__: {
    load(definition: {
      readonly id: string
      readonly factory: (require: (specifier: string) => unknown) => unknown
    }): void
  }
  __DEALS_BUTLER_DEBUG__?: unknown
}
