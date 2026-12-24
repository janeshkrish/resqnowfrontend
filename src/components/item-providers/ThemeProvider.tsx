import { createContext, useContext, useEffect, useState } from "react"

type Theme = "dark" | "light" | "system"

type ThemeProviderProps = {
    children: React.ReactNode
    defaultTheme?: Theme
    storageKey?: string
}

type ThemeProviderState = {
    theme: Theme
    setTheme: (theme: Theme) => void
    /** Keeps the page light whatever the customer chose, for the company website, which has no dark version. */
    holdLight: (hold: boolean) => void
}

const initialState: ThemeProviderState = {
    theme: "system",
    setTheme: () => null,
    holdLight: () => null,
}

const ThemeProviderContext = createContext<ThemeProviderState>(initialState)

export function ThemeProvider({
    children,
    defaultTheme = "system",
    storageKey = "vite-ui-theme",
}: ThemeProviderProps) {
    const [theme, setTheme] = useState<Theme>(
        () => (localStorage.getItem(storageKey) as Theme) || defaultTheme
    )

    const [light, holdLight] = useState(false)

    useEffect(() => {
        const root = window.document.documentElement

        root.classList.remove("light", "dark")

        if (light) {
            root.classList.add("light")
            return
        }

        if (theme === "system") {
            const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)")

            const applySystemTheme = () => {
                root.classList.remove("light", "dark")
                root.classList.add(mediaQuery.matches ? "dark" : "light")
            }

            applySystemTheme()

            // Listen for system theme changes
            mediaQuery.addEventListener("change", applySystemTheme)
            return () => mediaQuery.removeEventListener("change", applySystemTheme)
        }

        root.classList.add(theme)
    }, [theme, light])

    const value = {
        theme,
        setTheme: (theme: Theme) => {
            localStorage.setItem(storageKey, theme)
            setTheme(theme)
        },
        holdLight,
    }

    return (
        <ThemeProviderContext.Provider value={value}>
            {children}
        </ThemeProviderContext.Provider>
    )
}

export const useTheme = () => {
    const context = useContext(ThemeProviderContext)

    if (context === undefined)
        throw new Error("useTheme must be used within a ThemeProvider")

    return context
}
