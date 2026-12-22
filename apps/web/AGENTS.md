# AGENTS.md — My Car Tracker Web

> Context file for AI coding assistants working on this project.

---

## Project Overview

**My Car Tracker Web** is a personal app to centralize a car's expenses, fuel logs and maintenance (Mobile-First), built as a **pnpm monorepo workspace**.

### Workspace Structure

```
my-car-tracker/
├── apps/
│   ├── service/          # NestJS backend API (runs on port 3333)
│   └── web/              # Next.js 16 frontend (runs on port 3000)
├── packages/
│   ├── config/           # Shared Biome/TS config (@my-car-tracker/config)
│   ├── env/              # Environment variable schemas (@my-car-tracker/env)
│   ├── lib-auth/         # Better Auth: server, Next helpers, React client (git submodule: @lib/auth)
│   ├── lib-my-car-tracker-db/ # My Car Tracker schema and Prisma client (git submodule: @lib/my-car-tracker-db)
│   └── lib-ui/           # Design system tokens + shadcn components (git submodule: @lib/ui)
├── pnpm-workspace.yaml   # Workspace configuration and shared catalogs
├── biome.json            # Root linter/formatter config
├── scripts/check-version.mjs # Version & submodule catalog mismatch checker
└── package.json
```

### Key Technologies

| Layer          | Technology                                                |
| -------------- | --------------------------------------------------------- |
| Framework      | **Next.js 16** (App Router)                               |
| Language       | **TypeScript 5.9+**                                       |
| Package Mgr    | **pnpm** (workspace monorepo)                             |
| Styling        | **Tailwind CSS v4** + `tw-animate-css`                    |
| UI Library     | **shadcn/ui** (Base UI / Radix primitives)                |
| Variants       | `class-variance-authority` (cva)                          |
| Class Merging  | `clsx` + `tailwind-merge` → `cn()` utility               |
| Icons          | `lucide-react`                                            |
| State Mgmt     | `@tanstack/react-query` (server state)                    |
| Forms          | `@tanstack/react-form`                                    |
| URL State      | `nuqs`                                                    |
| Auth           | `better-auth` via `@lib/auth` (do not add `better-auth` to the app) |
| HTTP Client    | `axios`                                                   |
| Charts         | `recharts`                                                |
| Toasts         | `sonner`                                                  |
| Theme          | `next-themes` (light/dark)                                |
| Linter/Format  | **Biome** (tabs, single quotes, no semicolons)            |
| ORM            | **Prisma 7**                                              |

---

## Installing shadcn Components

This is a **pnpm workspace** project. To add a new shadcn component, you **MUST** run:

```bash
pnpm dlx shadcn@latest add <component_name>
```

Run this command from the `apps/web` directory. **Never** use `npx` — always use `pnpm dlx`.

The shadcn components live in the shared package `@lib/ui` (`packages/lib-ui`), not in the app. `apps/web/components.json` maps the `ui` and `utils` aliases to `@lib/ui/...`, so the CLI writes new components to `packages/lib-ui/src/components/` and adds their dependencies to `packages/lib-ui/package.json`. Changes there are committed in the `lib-ui` submodule repository (see `packages/lib-ui/AGENTS.md`).

---

## Frontend Architecture (`apps/web/src/`)

```
src/
├── app/              # Next.js App Router pages and layouts
├── features/         # Feature modules (profile, notifications, vehicles, fuel-logs, expenses, maintenances, schedules, dashboard, imports)
├── infrastructure/   # Infrastructure layer
│   ├── api/          # API client configuration
│   └── services/     # External services integration
├── shared/           # Shared modules
│   ├── components/   # App-specific shared components (AppLogo, Header); generic ones live in @lib/ui
│   ├── config/       # App configuration (menus, constants)
│   ├── hooks/        # Shared React and custom hooks (use-media-query, use-local-storage, etc.)
│   ├── lib/          # Core utilities: auth.ts, auth-client.ts and current-user.ts configure @lib/auth (createAuth, createAppAuthClient, createSessionHelpers)
│   ├── providers/    # React context providers
│   ├── store/        # Zustand global stores (auth, theme, etc.)
│   └── utils/        # General-purpose utilities
├── index.css         # Imports @lib/ui/globals.css (Tailwind + design tokens)
└── proxy.ts          # API proxy config
```

### Feature Module Structure

Feature modules live under `src/features/<feature>/` and follow this pattern:

```
features/<feature>/
├── api/              # API calls and request/response types (e.g. index.ts, types.ts)
├── components/       # Feature-specific React components
├── hooks/            # Custom React hooks (TanStack Query hooks, e.g. use<Feature>)
├── types/            # TypeScript domain & UI types
└── utils/            # Feature-specific helper functions (optional)
```

---

## Car Tracker Conventions

- **Active vehicle:** `useActiveVehicle()` (`features/vehicles/hooks/use-active-vehicle.ts`) returns the vehicle chosen in the header `VehicleSelector`, kept in `localStorage` (falls back to the first active vehicle). Pages and forms work on this vehicle.
- **Quick entry:** `QuickActions` (floating `+` button in the `(application)` layout) opens `FuelLogFormDialog`, `ExpenseFormDialog` or `MaintenanceFormDialog`. Forms use `ResponsiveDialog` (bottom `Sheet` on mobile, `Dialog` on desktop). Pages open their create form with `?new=1` (nuqs), used by the manifest shortcuts.
- **Notes import:** `/import` (botão "Importar do Notes" em abastecimentos e manutenções) lê o texto no service, mostra a prévia editável (`features/imports/utils/drafts.ts`) e grava o que ficou marcado. Abastecimentos importados vêm com `odometerKm`, `liters` e `pricePerLiter` nulos: a lista mostra "Importado · sem km" e o formulário aceita mantê-los vazios.
- **Tank level:** the fuel form has one field for the gauge after filling (`features/fuel-logs/utils/tank-level.ts`); "Cheio" sends `isFullTank`, the others send `tankLevelPercent`. Show estimated consumption (`isConsumptionEstimated`) as such ("≈", "Estimado").
- **Workshop tasks:** `MaintenanceTasksCard` (maintenances page) manages the "Para fazer na oficina" list; `UpcomingTasksCard` (dashboard) shows only pending tasks that have a date, grouped by type. They are separate from the preventive plans in `/schedules`. `MaintenanceFormDialog` lists the pending ones: each checked task becomes an item row and is sent in `completedTaskIds`.
- **Relaunch expense:** "Relançar" in the expense list opens `ExpenseFormDialog` with `relaunchOf`: a new entry with the same data, dated one year later, with years in the text bumped ("IPVA 2026" → "IPVA 2027").
- **Bills:** an expense with `isPaid: false` is a bill due on `date`. The form follows the date until the user touches "Já está paga"; `UpcomingBillsCard` (dashboard) lists all unpaid ones, regardless of the selected year.
- **Schedule forecast and snooze:** `describeForecast` and `activeSnooze` (`features/schedules/utils/schedule-labels.ts`). Snoozing is offered in the "⋮" menu of overdue plans.
- **Date fields:** use `DatePicker` from `@lib/ui/components/DatePicker` (value in `YYYY-MM-DD`), not `<input type="date">`.
- **Dates:** send calendar days as `YYYY-MM-DD` (`todayDateInputValue()` for the user's local today) and display them with `formatDate` (UTC).
- **Numbers typed by the user:** `parseDecimal` (accepts `5,899` and `5.899`) for liters/price; `formatCurrencyInput` + `parseValue` for R$ amounts.
- **Invalidation:** fuel log, expense and maintenance mutations also invalidate `VEHICLES_QUERY_KEY`, `SCHEDULES_QUERY_KEY` and `ANALYTICS_QUERY_KEY`, since they may raise the odometer, renew preventive schedules or update TCO totals.
- **Chart colors:** cost series use `--series-1..5` from `src/index.css` (categorical palette validated for color blindness, with dark-mode steps). Keep the fixed order: fuel, toll/parking, taxes/insurance, other, maintenance.
- **404s:** `api-client` redirects every 404 to `/not-found`, so only call by-id endpoints with ids that came from a list.

## State Management (Zustand)

Global stores live under `src/shared/store/`. Each store is a single file created with `create()` from `zustand`.

```
src/shared/store/
├── auth-store.ts        # Auth state (user, session, tokens)
├── theme-store.ts       # Theme state (mode, toggle)
└── ...
```

- Feature-specific stores (if needed) belong in `features/<feature>/store/`.
- Stores should be co-located with the components that consume them.
- Use `@tanstack/react-query` for server state (data fetching, mutations). Use Zustand only for **client-side** UI/authentication state.
- Do **not** store server-fetched data in Zustand — that belongs in React Query cache.

---

## Design System Tokens

Defined in `packages/lib-ui/src/styles/globals.css` (shared by every app that uses `@lib/ui`; `src/index.css` only imports it). All colors use **oklch** format. The system supports **light** and **dark** themes.

### Color Tokens (CSS Custom Properties)

| Token                          | Purpose                              |
| ------------------------------ | ------------------------------------ |
| `--background` / `--foreground`| Page background and primary text     |
| `--card` / `--card-foreground` | Card surfaces                        |
| `--popover` / `--popover-foreground` | Popover/dropdown surfaces      |
| `--primary` / `--primary-foreground` | Primary action color (dark: green `oklch(0.65 0.22 145)`) |
| `--secondary` / `--secondary-foreground` | Secondary surfaces           |
| `--muted` / `--muted-foreground`     | Muted/disabled states          |
| `--accent` / `--accent-foreground`   | Accent highlights              |
| `--destructive`                | Destructive/error actions            |
| `--border`                     | Border color                         |
| `--input`                      | Form input borders                   |
| `--ring`                       | Focus ring color (dark: green)       |
| `--sidebar-*`                  | Sidebar-specific tokens              |
| `--chart-1` through `--chart-6`| Chart color palette (emerald, blue, violet, amber, pink, cyan) |

### Radius Scale

Base radius: `--radius: 0.625rem`. All others derive from it:
- `--radius-sm`: `calc(var(--radius) - 4px)`
- `--radius-md`: `calc(var(--radius) - 2px)`
- `--radius-lg`: `var(--radius)` (base)
- `--radius-xl` through `--radius-4xl`: progressively larger

### Typography

- Font: `--font-sans: var(--font-inter), sans-serif` (Inter)
- Base body text: `text-xs` (~12px) with `text-xs/relaxed` line height
- Titles/headings: `text-sm` (~14px)

### Dark Mode

Activated via `.dark` class on `<html>`. The dark theme uses:
- Near-black backgrounds (`oklch(0.05 0 0)`)
- Green primary (`oklch(0.65 0.22 145)`)
- Lighter card surface (`oklch(0.16 0 0)`)
- Subtle borders (`oklch(0.2 0 0)`)

---

## Component Conventions

### shadcn UI Components (`@lib/ui` → `packages/lib-ui/src/components/`)

These are **generated by shadcn** and follow its patterns. **Do not manually create files here** — always use `pnpm dlx shadcn@latest add <name>` (from `apps/web`).

Import them by package name, e.g. `import { Button } from '@lib/ui/components/button'`.

#### Pattern Summary

1. **Function components** (not arrow functions, not `React.FC`)
2. **`data-slot` attribute** on every component root for identification
3. **`cn()` utility** for merging `className` (import from `@lib/ui/lib/utils`)
4. **Primitives from `@base-ui/react`** (Button, Input, Dialog, Select, Tabs)
5. **`@radix-ui/react-slot`** for `asChild` polymorphism
6. **`cva`** from `class-variance-authority` for variant definitions
7. **Named exports** only (no default exports in `ui/` files)
8. **No `React.forwardRef`** — use the latest React 19 ref-forwarding pattern
9. **Tailwind classes** use design system tokens (e.g. `bg-primary`, `text-muted-foreground`)

#### Available Components

| Component         | File                   | Primitives Used     |
| ----------------- | ---------------------- | ------------------- |
| Accordion         | `accordion.tsx`        | `@base-ui/react`    |
| Alert             | `alert.tsx`            | native              |
| AlertDialog       | `alert-dialog.tsx`     | `@base-ui/react`    |
| Avatar            | `avatar.tsx`           | native              |
| Badge             | `badge.tsx`            | `@base-ui/react`    |
| Button            | `button.tsx`           | `@base-ui/react`    |
| Card              | `card.tsx`             | native              |
| Checkbox          | `checkbox.tsx`         | `@base-ui/react`    |
| Dialog            | `dialog.tsx`           | `@base-ui/react`    |
| DropdownMenu      | `dropdown-menu.tsx`    | `@base-ui/react`    |
| Input             | `input.tsx`            | `@base-ui/react`    |
| Label             | `label.tsx`            | native              |
| NavigationMenu    | `navigation-menu.tsx`  | `@base-ui/react`    |
| Popover           | `popover.tsx`          | `@base-ui/react`    |
| Select            | `select.tsx`           | `@base-ui/react`    |
| Separator         | `separator.tsx`        | native              |
| Sheet             | `sheet.tsx`            | `@base-ui/react`    |
| Skeleton          | `skeleton.tsx`         | native              |
| Sonner (toasts)   | `sonner.tsx`           | `sonner`            |
| Table             | `table.tsx`            | native              |
| Tabs              | `tabs.tsx`             | `@base-ui/react`    |
| Tooltip           | `tooltip.tsx`          | `@base-ui/react`    |

### Custom Components (`src/shared/components/<Name>/`)

Generic custom components (no feature, API or app data) live in `@lib/ui` as `packages/lib-ui/src/components/<Name>/index.tsx` and must be registered in its `package.json` `exports` (see `packages/lib-ui/AGENTS.md`). Already there: `ConfirmDeleteDialog`, `DatePicker`, `FilterSelect`, `ModeToggle`, plus `ThemeProvider` in `@lib/ui/providers/theme-provider`. Only app-specific components stay in `src/shared/components/`.

When creating a **custom** (non-shadcn) component, follow this pattern:

```
src/shared/components/<ComponentName>/
└── index.tsx        # Single file with default or named export
```

#### Rules for Custom Components

1. **Folder per component** with an `index.tsx` entry point
2. **Use `'use client'`** directive if the component uses React hooks, browser APIs, or event handlers
3. **Compose with `@lib/ui` primitives** — import `Button`, `Card`, `DropdownMenu`, etc. from `@lib/ui/components/`
4. **Use design tokens** — use Tailwind classes that reference CSS custom properties (`bg-card`, `text-primary`, `border-border`, etc.)
5. **Use `lucide-react`** for icons
6. **Import aliases**: use `@/` path alias (maps to `src/`)
7. **Follow the same function component style** as shadcn components
8. **Use `cn()`** for conditional/merged classNames

#### Example Custom Component Template

```tsx
'use client'

import { Button } from '@lib/ui/components/button'
import { cn } from '@lib/ui/lib/utils'
import { SomeIcon } from 'lucide-react'

interface MyComponentProps {
  className?: string
  title: string
}

export function MyComponent({ className, title }: MyComponentProps) {
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <SomeIcon className="size-4 text-muted-foreground" />
      <span className="text-sm font-medium">{title}</span>
      <Button variant="outline" size="sm">
        Action
      </Button>
    </div>
  )
}
```

---

## Code Style & Formatting (Biome)

The project uses **Biome** for linting and formatting. Key rules:

| Rule               | Value                          |
| ------------------- | ------------------------------ |
| Indent style        | **Tabs**                       |
| Quotes              | **Single quotes** (`'`)        |
| JSX quotes          | **Double quotes** (`"`)        |
| Semicolons          | **As needed** (omit when possible) |
| Trailing commas     | **None**                       |
| Unused imports      | **Warn** (auto-fix)            |
| Class sorting       | **Warn** (tailwind class order via `useSortedClasses` for `clsx`, `cva`, `cn`) |
| Self-closing tags   | **Required** (`<div />`)       |

### Import Order (enforced by Biome)

Biome enforces a specific import order with blank-line separation:

```tsx
// 1. Node/Bun built-ins
// 2. npm packages (react, next, lucide-react, etc.)

// 3. Workspace packages (@my-car-tracker/*)

// 4. Absolute aliases (@/shared/components/*, @/features/*, etc.)

// 5. Relative imports (./*, ../*) 
```

---

## Common Patterns

### URL State with nuqs

```tsx
import { useQueryState } from 'nuqs'

const [selectedYear, setSelectedYear] = useQueryState('year')
```

### Dynamic Rendering / Offscreen Components (React 19)

Use React's `<Activity>` to keep components mounted but paused (preserving DOM, scroll, state, and stopping effects/queries) when they are visually hidden (like inactive tabs or multi-step forms).

```tsx
import { Activity } from 'react'

// Example in Tabs (requires `keepMounted` on the container so it doesn't unmount the Activity)
<TabsContent value="profile" keepMounted>
  <Activity mode={activeTab === 'profile' ? 'visible' : 'hidden'}>
    <HeavyComponent />
  </Activity>
</TabsContent>
```

### Toasts

```tsx
import { toast } from 'sonner'

toast.success('Operation completed')
toast.error('Something went wrong')
```

### API & Hooks Architecture (Server vs Client Separation)

A arquitetura de features do frontend separa estritamente **camada HTTP / Server-Side** de **gerenciamento de cache / Client-Side**:

1. **`features/<feature>/api/` (Server-Side / HTTP Layer)**:
   - Funções assíncronas puras (`index.ts`) que disparam requisições HTTP via `axios` e os tipos/DTOs de payload e resposta (`types.ts`).
   - **Propósito**: Pode ser consumida diretamente no **Server-Side** (Server Components do App Router, Route Handlers) ou fornecida como `queryFn`/`mutationFn` para os hooks de cliente.
   - Não contém hooks do React nem acoplamento com TanStack Query.

2. **`features/<feature>/hooks/` (Client-Side / TanStack Query Layer)**:
   - Exclusivo para componentes cliente (`'use client'`).
   - Aproveita os caches globais, refetching e deduplicação do `@tanstack/react-query`.
   - Exporta as constantes de Query Key (`export const <FEATURE>_QUERY_KEY = '...'`).
   - Expõe queries com `placeholderData: (prev) => prev`.
   - Expõe mutations granulares (`useCreate...`, `useUpdate...`, `useDelete...`) que já encapsulam `onSuccess` (com `toast.success` e `queryClient.invalidateQueries`) e `onError` (com `toast.error`).
   - **Regra**: Componentes cliente devem consumir esses hooks customizados em vez de criar `useMutation` ad-hoc nas telas.

#### Padrão Oficial de Feature Hooks (Referência: `features/profile/hooks/use-avatar.ts`)

```tsx
// features/<feature>/hooks/use-<feature>.ts
import { useMutation, useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'

import { queryClient } from '@/shared/providers/query-client'
import {
  createItem,
  deleteItem,
  getItemById,
  listItems,
  updateItem
} from '../api'
import type {
  CreateItemDTO,
  ListItemsParams,
  UpdateItemDTO
} from '../api/types'

export const ITEM_QUERY_KEY = 'items'

// 1. Queries
export function useItems(params?: ListItemsParams) {
  return useQuery({
    queryKey: [ITEM_QUERY_KEY, params],
    queryFn: () => listItems(params),
    placeholderData: (prev) => prev
  })
}

export function useItem(id: string) {
  return useQuery({
    queryKey: [ITEM_QUERY_KEY, id],
    queryFn: () => getItemById(id)
  })
}

// 2. Mutations granulares (com toast e invalidação automática de cache)
export function useCreateItem() {
  return useMutation({
    mutationFn: (dto: CreateItemDTO) => createItem(dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [ITEM_QUERY_KEY] })
      toast.success('Item criado com sucesso!')
    },
    onError: (error: any) => {
      const message =
        error.response?.data?.message ||
        error.message ||
        'Erro ao criar item'
      toast.error(message)
    }
  })
}

export function useUpdateItem() {
  return useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: UpdateItemDTO }) =>
      updateItem(id, dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [ITEM_QUERY_KEY] })
      toast.success('Item atualizado com sucesso!')
    },
    onError: (error: any) => {
      const message =
        error.response?.data?.message ||
        error.message ||
        'Erro ao atualizar item'
      toast.error(message)
    }
  })
}

export function useDeleteItem() {
  return useMutation({
    mutationFn: (id: string) => deleteItem(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [ITEM_QUERY_KEY] })
      toast.success('Item excluído com sucesso!')
    },
    onError: (error: any) => {
      const message =
        error.response?.data?.message ||
        error.message ||
        'Erro ao excluir item'
      toast.error(message)
    }
  })
}
```

> [!IMPORTANT]
> **Consumo em Componentes Cliente**:
> Os hooks de query retornam a instância de `useQuery`. Sempre desestruture a propriedade `data`:
> ```tsx
> const { data: items = [], isLoading } = useItems()
> const { mutate: createItem, isPending } = useCreateItem()
> ```

---

## Creating a New Feature

Ao criar uma nova feature, siga esta ordem de implementação:

### 1. Criar a estrutura de diretórios

```
features/<feature>/
├── api/              # Camada HTTP pura (index.ts) e DTOs (types.ts) — Server-Side & QueryFn

├── store/            # Zustand store (only if needed)
├── components/       # Componentes React da feature (Dialogs, Cards, Tables)
├── hooks/            # Custom hooks TanStack Query (use-<feature>.ts) — Client-Side
├── types/            # Tipos e interfaces de domínio e UI
└── utils/            # Utilitários e cálculos específicos da feature (opcional)
```

### 2. Implementar a camada HTTP (`features/<feature>/api/`)

Crie funções assíncronas puras em `api/index.ts` usando a instância base do axios de `@/infrastructure/api/`. Defina os DTOs em `api/types.ts`.

### 3. Criar os Custom Hooks (`features/<feature>/hooks/use-<feature>.ts`)

Implemente os hooks conforme o padrão oficial acima, exportando as constantes de query key, queries com `placeholderData`, e mutations com tratamento automático de toasts e `queryClient.invalidateQueries`.

### 4. Construir os Componentes de UI (`features/<feature>/components/`)

Consuma os custom hooks nos componentes cliente. Utilize os componentes primitivos de `@/shared/components/ui/` (shadcn) e componha layouts com `cn()` e design tokens.

### 5. Configurar Rotas em `app/`

Crie a rota sob `app/(application)/<feature>/page.tsx`. Se a página for um Server Component, ela pode pré-carregar dados via `api/` ou delegar o ciclo de vida dinâmico para um `<Feature>Client.tsx` que consome os hooks de `hooks/`.

---

## PWA & App Icons

The app is installable on Android and iOS. Everything is generated from code: there is no `favicon.ico` and no icon PNG in the repo.

| File | Purpose |
| --- | --- |
| `src/shared/components/AppLogo/index.tsx` | **Single source of the logo** (side-view car over a dashed road, plain SVG). Inherits the text color (`<AppLogo className="size-6 text-primary" />`). Used by the Header, the auth pages and every generated icon. Use it instead of a lucide icon wherever the brand appears. |
| `src/shared/lib/app-icon.tsx` | `renderAppIcon(size, { glyphRatio, rounded })`: renders `AppLogo` on an opaque background with `ImageResponse`. `APP_COLORS` holds the theme tokens in hex. |
| `src/app/icon.tsx` | `generateImageMetadata` serves `/icon/32` (browser tab favicon, rounded tile), `/icon/192` and `/icon/512` (manifest). |
| `src/app/apple-icon.tsx` | 180×180 `apple-touch-icon` for the iOS home screen (must be opaque: transparency turns black). |
| `src/app/manifest.ts` | Web app manifest: `standalone`, `pt-BR`, icons and Android `shortcuts` (Novo abastecimento → `/fuel-logs?new=1`, Nova despesa → `/expenses?new=1`). |
| `src/app/layout.tsx` | `appleWebApp` (iOS title and standalone mode), `formatDetection: { telephone: false }` (stops Safari from linking money values and numbers as phone numbers) and `themeColor` per color scheme. |

Rules:

- **Changing the logo:** edit only `AppLogo`. The favicon, PWA icons and Header follow.
- **Maskable safe zone:** Android crops the icon to the launcher shape and keeps only a centered circle of 80% of the side. Keep `glyphRatio` ≤ ~0.56 for `/icon/192` and `/icon/512` (currently 0.5); the same PNG is declared as `any` and `maskable`.
- **Icons are square and opaque**, with no rounded corners: Android and iOS apply their own mask. Only the 32px favicon has a rounded background.
- **Hex colors:** the manifest, the `theme-color` meta and `ImageResponse` cannot read CSS variables, so they use `APP_COLORS`. This is the one exception to "never hardcode colors". Keep it in sync with `--background` / `--primary` in `packages/lib-ui/src/styles/globals.css`.
- **`basePath`:** Next does not prefix URLs inside the manifest. Every `src`, `start_url`, `scope` and shortcut `url` in `manifest.ts` is built with `env.NEXT_PUBLIC_BASE_PATH`.
- **iOS status bar:** `statusBarStyle: 'default'`. Switching to `black-translucent` puts content under the clock and requires `viewportFit: 'cover'` plus `env(safe-area-inset-*)` padding (Sheets and Dialogs included).
- **Not implemented:** iOS splash screens (`apple-touch-startup-image`, one image per device resolution) and a service worker (offline support / install prompt customization).

---

## Dependency Version & Submodule Verification

The workspace includes a version checker (`scripts/check-version.mjs`) that verifies dependency consistency across:
- Root `package.json` and all apps (`apps/*`)
- Workspace packages and Git submodules (`packages/*`, `.gitmodules`)
- Shared catalog definitions in `pnpm-workspace.yaml` (`catalog:`)

It flags:
- **Version Mismatches**: When packages/submodules use different versions of the same library (e.g. `typescript`, `@types/node`).
- **Catalog Inconsistencies**: When a dependency defined in `catalog:` is hardcoded or differs in a package/submodule.
- **Submodule Discrepancies**: Highlights differences specifically originating from Git submodules like `packages/lib-auth` and `packages/lib-ui`.

Run verification at any time:

```bash
pnpm check-versions
```

---

## Do's and Don'ts

### ✅ Do

- Use `pnpm dlx shadcn@latest add <name>` to install shadcn components
- Use `Tooltip`, `TooltipTrigger`, and `TooltipContent` from `@lib/ui/components/tooltip` for icon buttons, action hints, and truncated texts instead of native HTML `title`
- Use `cn()` from `@lib/ui/lib/utils` for all dynamic classNames
- Use design tokens (`bg-primary`, `text-muted-foreground`, etc.) — never hardcode colors
- Use `lucide-react` for icons
- Use function declarations (not arrow functions) for components
- Add `data-slot` attributes to custom component roots
- Use `'use client'` only when the component needs client-side features
- Use `shared/hooks/` for reusable hooks and `features/<feature>/hooks/` for feature-specific hooks
- Import with `@/` alias, never with relative paths to other top-level directories
- Keep text sizing consistent: `text-xs` for body, `text-sm` for titles/headings
- Run `pnpm check-versions` to ensure dependency alignment with submodules and `catalog:`
- Format with Biome before committing (tabs, single quotes, no trailing commas)

### ❌ Don't

- Don't use native HTML `title` attribute for tooltips or action hints — always use shadcn `Tooltip` from `@lib/ui/components/tooltip`
- Don't manually create files in `packages/lib-ui/src/components/` — use shadcn CLI (from `apps/web`)
- Don't put app-specific code (features, API calls, `next/*`) in `@lib/ui` — it is shared across projects
- Don't use `npx` — use `pnpm dlx`
- Don't use `React.FC` or `React.forwardRef` — use modern function components
- Don't hardcode hex/rgb colors — use oklch tokens from the design system (only exception: `APP_COLORS` for the manifest and generated icons, see [PWA & App Icons](#pwa--app-icons))
- Don't use semicolons unless syntactically required
- Don't use arrow functions for component definitions (use `function` declarations)
- Don't use `React.useState` fully qualified — just import `{ useState }` from react
- Don't install dependencies with `npm` — always use `pnpm add` (with `-w` for root, or scoped to workspace)

---

## Running the Project

```bash
# Install dependencies
pnpm install

# Run the web app (dev mode, port 3000)
pnpm --filter web dev

# Build for production
pnpm --filter web build

# Check dependency versions & catalog alignment across workspace/submodules
pnpm check-versions

# Lint & format
pnpm biome check --write .
```

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
