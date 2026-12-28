import { createContext, useContext } from 'react'

export type Lang = 'en' | 'ha'

export type LanguageContextValue = {
  lang: Lang
  setLang: (next: Lang) => void
  toggleLang: () => void
}

export const LanguageContext = createContext<LanguageContextValue>({
  lang: 'en',
  setLang: () => {},
  toggleLang: () => {},
})

export function useLanguage() {
  return useContext(LanguageContext)
}
