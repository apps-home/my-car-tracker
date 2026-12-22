# My Car Tracker — Documentação de Conceito e Arquitetura

> Documento de referência arquitetural e funcional para o desenvolvimento do sistema pessoal de gestão de gastos automotivos e controle de manutenções preventivas/periódicas. É um sistema independente — repositório, banco, usuários e infraestrutura próprios — que usa os submódulos compartilhados `@lib/auth` e `@lib/ui` apenas como ferramentas e tem o próprio submódulo de banco (`@lib/my-car-tracker-db`).

---

## 1. Visão Geral e Objetivo

O objetivo do sistema é substituir o controle manual atualmente feito no **Apple Notes (iPhone)** por uma plataforma web **Mobile-First** (focada em lançamento rápido no posto, pedágio ou oficina pelo celular) e **Desktop** (focada em análise histórica, gráficos de custo e planejamento de revisões).

### Problemas Resolvidos
1. **Registro Centralizado de Despesas**: Combustível, pedágios, estacionamentos, manutenções corretivas/preventivas, documentação (IPVA, licenciamento), seguro, estética/lavagem e multas.
2. **Controle Inteligente de Manutenções Preventivas e Periódicas (Tempo × Quilometragem)**:
   - Monitoramento automático do vencimento de itens periódicos por **tempo** (ex.: troca de óleo a cada 6 meses ou 1 ano, fluido de freio a cada 2 anos) **e/ou por quilometragem** (ex.: a cada 10.000 km), alertando sempre pelo critério que vencer primeiro.
3. **Métricas Automáticas do Veículo**:
   - Consumo real (`km/L`) por tipo de combustível (Gasolina Comum/Aditivada, Etanol, Diesel).
   - Custo por quilômetro rodado (`R$/km`) apenas de combustível e custo total (TCO — *Total Cost of Ownership*).
   - Histórico completo de oficina (peças trocadas, mão de obra, garantia das peças e notas fiscais anexadas).

---

## 2. Pilares Tecnológicos

A aplicação usa a mesma stack dos outros sistemas pessoais, para reaproveitar código (pelos libs) e servidores (a VM Oracle e o PostgreSQL), sem compartilhar dados:

| Camada | Tecnologia |
|---|---|
| **Frontend Framework** | **Next.js 16** (App Router, React 19, Mobile-First) |
| **Backend Framework** | **NestJS 12** (Arquitetura Modular DDD / Clean Architecture) |
| **Banco de Dados & ORM** | **PostgreSQL** (database próprio no cluster Neon em DEV e na VM Oracle em PROD) + **Prisma 7** (schema, migrations e client no submódulo próprio `@lib/my-car-tracker-db`) |
| **Design System & UI** | **Tailwind CSS v4** (`oklch`), **shadcn/ui** (`base-nova` / Base UI) via submódulo `@lib/ui` |
| **State & Data Fetching** | `@tanstack/react-query`, `@tanstack/react-form`, Zustand (client state) e `nuqs` (URL state) |
| **Processamento Assíncrono** | **Redis + BullMQ** (Redis próprio; filas e Cron Jobs diários de alertas de manutenção) |
| **Autenticação** | **Better Auth** via `@lib/auth` (usuários e sessões próprios, E-mail / OAuth) |
| **Notificações** | **Novu** (application própria, Inbox In-App) + **n8n** (webhooks próprios para alertas de vencimento via e-mail/push/WhatsApp) |
| **Armazenamento de Arquivos** | **Cloudflare R2** (bucket próprio para notas fiscais de oficina, comprovantes e foto do veículo) |
| **Gerenciador & Qualidade** | **pnpm** (workspace monorepo com `catalog:`) + **Biome** (tabs, single quotes, no semicolons) |

---

## 3. Independência do Sistema e Uso dos Libs

O My Car Tracker **não conhece outros sistemas**: não importa, configura nem menciona nenhum deles, e uma mudança em outro sistema nunca exige mudança aqui. Os libs compartilhados (`@lib/auth` e `@lib/ui`) são só ferramentas para não duplicar lógica: nenhum contém schema, variável de ambiente ou nome de sistema, e o My Car Tracker atualiza o ponteiro de cada submódulo quando quiser. O banco **não** é compartilhado como lib: o My Car Tracker tem o próprio submódulo com schema, migrations e client (`@lib/my-car-tracker-db`). Uso e regras dos libs estão no `README.md` e no `AGENTS.md` de cada um.

| Compartilhado | Próprio do My Car Tracker |
|---|---|
| Código dos libs: Better Auth (`@lib/auth`) e design system (`@lib/ui`) | Repositório, submódulo de banco (`@lib/my-car-tracker-db`: schema, migrations e client), usuários e sessões |
| Servidores: a VM Oracle e o PostgreSQL | Database e role no PostgreSQL, Redis, application do Novu, bucket do R2, webhooks do n8n, projeto do Sentry, imagens e containers |

### 3.1 Repositório

```text
my-car-tracker/                          # repositório próprio (monorepo pnpm)
├── apps/
│   ├── service/                       # NestJS 12
│   └── web/                           # Next.js 16 (Mobile-First)
├── packages/
│   ├── lib-my-car-tracker-db/           # submódulo @lib/my-car-tracker-db: schema, migrations e client do sistema
│   │   ├── prisma.config.ts           # lê DATABASE_URL (my_car_tracker_db)
│   │   └── src/
│   │       ├── client/index.ts        # getDriver(): PrismaPg sobre um Pool do pg
│   │       ├── prisma/
│   │       │   ├── schema.prisma      # schemas: ["better-auth", "my-car-tracker"] (seção 4)
│   │       │   └── migrations/
│   │       └── index.ts               # prisma, prismaMyCarTracker e prismaAuth
│   ├── lib-auth/                      # submódulo @lib/auth (compartilhado)
│   └── lib-ui/                        # submódulo @lib/ui (compartilhado)
└── pnpm-workspace.yaml                # publicHoistPattern: ['@nestjs/*'] (seção 3.3)
```

### 3.2 Banco de Dados (`@lib/my-car-tracker-db`)

Os usuários **não** são compartilhados entre sistemas: o My Car Tracker tem o próprio database, com o próprio schema `better-auth`, no mesmo servidor PostgreSQL dos outros sistemas. Schema, migrations, `prisma.config.ts` e client ficam no submódulo `lib-my-car-tracker-db` (repositório `apps-home/lib-my-car-tracker-db`):

- `build`: `prisma generate && tsc` para `dist/` (CommonJS), consumido pelo `dist` no service e no web.
- `src/client/index.ts`: `getDriver()` com `PrismaPg` sobre um `Pool` do `pg`, lendo `DATABASE_URL` no primeiro acesso.
- `src/index.ts`: `prisma` (um client por processo, guardado no `globalThis` fora de produção por causa do hot reload do Next), mais os recortes `prismaMyCarTracker` (models de `my-car-tracker`) e `prismaAuth` (models de `better-auth`), usados como providers no NestJS, e os tipos `MyCarTracker` e `Auth`.
- Scripts `migrate`, `migrate:deploy`, `migrate:status`, `push` e `studio`.

Não existe lib de banco genérico: o driver (`src/client/index.ts`, cerca de 20 linhas) é código deste repositório e evolui aqui.

`DATABASE_URL` (no `.env` do `lib-my-car-tracker-db`, para o CLI do Prisma, e no ambiente de cada app):

```env
# DEV (cluster Neon)
DATABASE_URL="postgresql://my_car_tracker:***@<host-neon>/my_car_tracker_db?sslmode=verify-full"

# PROD (PostgreSQL da VM Oracle)
DATABASE_URL="postgresql://my_car_tracker:***@<host>:5432/my_car_tracker_db"
```

- **Role próprio** (`my_car_tracker`), dono só do `my_car_tracker_db`: as credenciais do My Car Tracker não abrem outros databases do servidor.
- O `migrate` roda no `lib-my-car-tracker-db`, que só tem a URL do `my_car_tracker_db`: não há como aplicar as tabelas no banco de outro sistema.
- `@prisma/client`, `@prisma/adapter-pg`, `pg` e `prisma` ficam no `package.json` do `lib-my-car-tracker-db`, com versões fixadas (sem `catalog:`, como nos outros submódulos).
- `sslmode=verify-full` no Neon: com `require`, o `pg` avisa que o modo muda de sentido na próxima versão major.
- Sync PROD → DEV, se for usado: workflow próprio, só do `my_car_tracker_db`.

### 3.3 Autenticação (`@lib/auth`)

- **Web:** `shared/lib/auth.ts` chama `createAuth({ appName: 'My Car Tracker', cookiePrefix: 'my-car-tracker', secret, baseURL, trustedOrigins, prisma, sendResetPassword })` de `@lib/auth/server`; `auth-client.ts`, `current-user.ts` e a rota `api/auth/[...all]` usam `createAppAuthClient`, `createSessionHelpers` e `createAuthRouteHandler`.
- **Cookies:** o `cookiePrefix` próprio (`my-car-tracker.session_token`) evita colisão com a sessão de outro sistema no mesmo host.
- **Service:** `AuthModule.forRoot({ sessionStore: PrismaSessionStore })` e `@CurrentUserId()` de `@lib/auth/nest`; o `PrismaSessionStore` lê o `prismaAuth` do `@lib/my-car-tracker-db` (`apps/service/src/infra/auth/prisma-session-store.ts`).
- **`pnpm-workspace.yaml`:** `publicHoistPattern: ['@nestjs/*']`. Sem isso, a imagem de produção (`pnpm install --prod`) não encontra o `@nestjs/common` a partir de `packages/lib-auth` e o service não sobe (detalhes no `AGENTS.md` do `lib-auth`).
- **Variáveis do web:** `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` e, opcional, `BETTER_AUTH_TRUSTED_ORIGINS` (origens extras separadas por vírgula, ex.: IPs da rede local em dev).
- **Schema:** `User`, `Session`, `Account` e `Verification` copiados de `@lib/auth/prisma/better-auth.prisma`, com as relações inversas do domínio no `User` (seção 4.2).
- **Redefinição de senha:** o `sendResetPassword` chama um webhook do n8n só do My Car Tracker.

### 3.4 Design System (`@lib/ui`)

O submódulo `packages/lib-ui` é consumido diretamente como código-fonte (`transpilePackages: ['@lib/ui']`):

- **Tokens e Tema**: Importação direta de `@import "@lib/ui/globals.css";` garantindo a mesma identidade visual corporativa/minimalista (cores em `oklch`, suporte nativo a Light/Dark mode e tipografia `Inter`).
- **Componentes Prontos Reutilizados**:
  - Primitivos shadcn (`base-nova`): `Button`, `Card`, `Dialog`, `Sheet`, `Tabs`, `Table`, `Select`, `Badge`, `Input`, `Label`, `Tooltip`, `Popover`, `DropdownMenu`, `Skeleton`, `Sonner`.
  - Customizados do `@lib/ui`: `ConfirmDeleteDialog`, `FilterSelect`, `ModeToggle`, `ThemeProvider`.
- **Evolução do `@lib/ui` durante o projeto**:
  - Componentes 100% genéricos que surgirem na construção do sistema automotivo (ex.: `DatePicker` com locale `pt-BR`, `CurrencyInput` ou `EmptyState`) podem ser adicionados ao `@lib/ui` e registrados no `exports` do `package.json`. Ficam disponíveis para qualquer sistema que atualizar o ponteiro do submódulo, e nenhum é obrigado a atualizar.

### 3.5 Infraestrutura Própria

| Recurso | No My Car Tracker |
|---|---|
| **Redis / BullMQ** | Redis próprio (outro container na VM). Para dividir a instância, use outro banco lógico (opção `db` da conexão), e as chaves nunca se misturam |
| **Novu** | Application própria: workflows, Inbox e subscribers separados |
| **Cloudflare R2** | Bucket próprio, com token de API restrito a ele |
| **n8n** | Workflows e webhooks próprios (ex.: `/webhook/my-car-tracker/send-reset-password`) |
| **Sentry** | Projeto próprio |
| **Deploy** | Imagens no GHCR, containers, domínio, secrets e variáveis próprios |

---

## 4. Modelagem do Banco de Dados (`packages/lib-my-car-tracker-db/src/prisma/schema.prisma`)

O banco `my_car_tracker_db` utiliza dois schemas PostgreSQL:
- `better-auth`: `user`, `session`, `account`, `verification`, copiados do modelo de referência do `@lib/auth` (os usuários são só deste sistema).
- `my-car-tracker`: tabelas do domínio automotivo.

### 4.1 Visão Geral das Tabelas (`my-car-tracker`)

| Tabela | Descrição |
|---|---|
| `vehicles` | Veículo cadastrado pelo usuário. Suporta múltiplos veículos (atual e anteriores). Guarda quilometragem atual (`currentOdometerKm`), placa, capacidade do tanque e combustível padrão. |
| `fuel_logs` | Registro de abastecimentos. Armazena data, odômetro no momento do abastecimento, tipo de combustível, litros, preço por litro, valor total, flag `isFullTank`, nome do posto e consumo calculado (`consumptionKmPerLiter`). |
| `vehicle_expenses` | Despesas diversas e operacionais do carro: **Pedágios**, **Estacionamento**, **IPVA**, **Licenciamento**, **Seguro**, **Lavagem/Estética**, **Multas** e **Acessórios**. |
| `maintenance_records` | Registro de uma ida à oficina / revisão executada (preventiva ou corretiva). Armazena data, odômetro, oficina, valor de mão de obra, valor de peças, valor total e anexo da nota fiscal/OS (Cloudflare R2). |
| `maintenance_items` | Peças ou serviços individuais dentro de um `maintenance_record` (ex.: "Óleo 5W30 Sintético", "Filtro de Óleo", "Pastilhas de Freio Dianteiras"), com custo individual, garantia em meses (`warrantyMonths`) e vínculo opcional com um agendamento periódico (`scheduleId`). |
| `maintenance_schedules` | Regras de manutenção preventiva/periódica configuradas para o veículo (ex.: "Troca de Óleo e Filtro" a cada **6 meses** ou **10.000 km**). Controla a última execução, o próximo vencimento (data e km) e o status atual. |
| `maintenance_tasks` | Lista "Para fazer na oficina": pendências da próxima visita, itens futuros (com mês/ano alvo opcional) e tarefas periódicas por intervalo de dias (lavagem, calibragem). Não tem km, custo nem vínculo com `maintenance_schedules`. |

### 4.2 Definição do Schema Prisma

```prisma
generator client {
  provider = "prisma-client"
  output   = "./generated/prisma"
}

datasource db {
  provider = "postgresql"
  schemas  = ["better-auth", "my-car-tracker"]
}

// ==========================================
// SCHEMA: better-auth
// ==========================================
// User, Session, Account e Verification copiados de @lib/auth/prisma/better-auth.prisma.
// O User ganha as relações inversas do domínio (trecho):
//
// model User {
//   ...
//   vehicles             Vehicle[]
//   fuelLogs             FuelLog[]
//   expenses             VehicleExpense[]
//   maintenanceRecords   MaintenanceRecord[]
//   maintenanceSchedules MaintenanceSchedule[]
//   maintenanceTasks     MaintenanceTask[]
// }

// ==========================================
// SCHEMA: my-car-tracker
// ==========================================

enum FuelType {
  GASOLINE_COMMON
  GASOLINE_ADDITIVE
  GASOLINE_PREMIUM
  ETHANOL
  DIESEL
  GNV

  @@schema("my-car-tracker")
}

enum ExpenseCategory {
  TOLL          // Pedágio
  PARKING       // Estacionamento
  IPVA          // Imposto anual
  LICENSING     // Licenciamento / Taxas DETRAN
  INSURANCE     // Seguro automotivo
  CAR_WASH      // Lavagem / Estética / Higienização
  FINE          // Multa de trânsito
  ACCESSORY     // Acessórios / Equipamentos
  OTHER         // Outras despesas

  @@schema("my-car-tracker")
}

enum PaymentMethod {
  TAG           // Sem Parar, Veloe, ConectCar, Taggy
  PIX
  CREDIT_CARD
  DEBIT_CARD
  CASH
  MEAL_VOUCHER  // Vale-refeição / vale-alimentação (VR/VA)

  @@schema("my-car-tracker")
}

enum MaintenanceType {
  PREVENTIVE    // Revisão periódica / preventiva
  CORRECTIVE    // Conserto de defeito / quebra
  INSPECTION    // Vistoria / Laudo / Alinhamento

  @@schema("my-car-tracker")
}

enum ScheduleTriggerRule {
  TIME_ONLY           // Ex.: Palhetas do limpador (a cada 12 meses)
  ODOMETER_ONLY       // Ex.: Rodízio de pneus (a cada 10.000 km)
  WHICHEVER_COMES_FIRST // Ex.: Troca de óleo (6 meses OU 10.000 km)

  @@schema("my-car-tracker")
}

enum ScheduleAlertStatus {
  ON_TRACK      // Em dia
  DUE_SOON      // Próximo do vencimento (dentro da janela de alerta)
  OVERDUE       // Vencido (por tempo ou por km)

  @@schema("my-car-tracker")
}

enum MaintenanceTaskPriority {
  NEXT_VISIT // Próxima parada na oficina
  FUTURE // Futuras manutenções / Upgrades / Longo prazo
  RECURRING // Tarefa periódica (lavagem, água do radiador, calibragem)

  @@schema("my-car-tracker")
}

model Vehicle {
  id                     String   @id @default(uuid())
  userId                 String
  name                   String   // Apelido (ex.: "Civic Touring", "Polo Highline")
  brand                  String   // Ex.: Honda, Volkswagen
  model                  String   // Ex.: Civic, Polo
  modelYear              Int      // Ex.: 2023
  manufactureYear        Int?     // Ex.: 2022
  licensePlate           String?  // Placa Mercosul/Antiga
  color                  String?
  currentOdometerKm      Int      // Atualizado automaticamente a cada lançamento com km maior
  initialOdometerKm      Int      // Km no momento em que o usuário adquiriu/cadastrou o carro
  fuelTankCapacityLiters Int?     // Capacidade do tanque (ex.: 50L)
  defaultFuelType        FuelType @default(GASOLINE_COMMON)
  photoUrl               String?
  isActive               Boolean  @default(true) // false quando o veículo é vendido
  notes                  String?
  createdAt              DateTime @default(now())
  updatedAt              DateTime @updatedAt

  user                 User                  @relation(fields: [userId], references: [id], onDelete: Cascade)
  fuelLogs             FuelLog[]
  expenses             VehicleExpense[]
  maintenanceRecords   MaintenanceRecord[]
  maintenanceSchedules MaintenanceSchedule[]
  maintenanceTasks     MaintenanceTask[]

  @@index([userId, isActive])
  @@map("vehicles")
  @@schema("my-car-tracker")
}

model FuelLog {
  id                    String         @id @default(uuid())
  vehicleId             String
  userId                String
  date                  DateTime       // Data do abastecimento
  // Km, litros e preço ficam vazios só nos importados do Notes, que só têm o valor
  odometerKm            Int?           // Odômetro no momento do abastecimento
  fuelType              FuelType
  liters                Decimal?       @db.Decimal(10, 3) // Ex.: 42.350 L
  pricePerLiter         Decimal?       @db.Decimal(10, 3) // Ex.: R$ 5.899
  totalCost             Decimal        @db.Decimal(12, 2) // Ex.: R$ 249.82
  reimbursedAmount      Decimal        @default(0) @db.Decimal(12, 2) // Ajuda / divisão de combustível recebida
  sharedWith            String?        // Quem ajudou (ex.: "Pai, Mãe")
  isFullTank            Boolean        @default(true)     // Essencial para cálculo exato de km/L
  tankLevelPercent      Int?           // Ponteiro depois de abastecer (0-100), para estimar o km/L; vazio no tanque cheio
  gasStationName        String?        // Nome do posto / bandeira
  paymentMethod         PaymentMethod?
  // Calculado automaticamente quando isFullTank = true e o anterior também foi tanque cheio
  distanceDrivenKm      Int?
  consumptionKmPerLiter Decimal?       @db.Decimal(10, 2) // Ex.: 12.45 km/L
  costPerKm             Decimal?       @db.Decimal(10, 4) // Ex.: R$ 0.4738 / km
  isConsumptionEstimated Boolean       @default(false)    // true quando o consumo veio do nível do tanque
  notes                 String?
  createdAt             DateTime       @default(now())
  updatedAt             DateTime       @updatedAt

  vehicle Vehicle @relation(fields: [vehicleId], references: [id], onDelete: Cascade)
  user    User    @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([vehicleId, date(sort: Desc)])
  @@index([vehicleId, odometerKm(sort: Desc)])
  @@index([userId])
  @@map("fuel_logs")
  @@schema("my-car-tracker")
}

model VehicleExpense {
  id              String          @id @default(uuid())
  vehicleId       String
  userId          String
  category        ExpenseCategory
  date            DateTime
  amount          Decimal         @db.Decimal(12, 2)
  description     String          // Ex.: "Pedágio Bandeirantes (Ida/Volta)", "IPVA 1ª Parcela"
  locationOrRoute String?         // Ex.: "SP-348 Campinas", "Shopping Iguatemi"
  odometerKm      Int?            // Opcional para despesas gerais
  paymentMethod   PaymentMethod?
  receiptUrl      String?         // Comprovante no Cloudflare R2
  notes           String?
  isPaid          Boolean         @default(true) // false = a pagar; a data é o vencimento
  lastNotifiedAt  DateTime?       // Último aviso de vencimento enviado
  createdAt       DateTime        @default(now())
  updatedAt       DateTime        @updatedAt

  vehicle Vehicle @relation(fields: [vehicleId], references: [id], onDelete: Cascade)
  user    User    @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([vehicleId, category, date(sort: Desc)])
  @@index([vehicleId, date(sort: Desc)])
  @@index([userId])
  @@map("vehicle_expenses")
  @@schema("my-car-tracker")
}

model MaintenanceRecord {
  id           String          @id @default(uuid())
  vehicleId    String
  userId       String
  type         MaintenanceType @default(PREVENTIVE)
  title        String          // Ex.: "Revisão de 40.000 km", "Troca de Óleo e Filtros"
  date         DateTime
  odometerKm   Int
  workshopName String?         // Nome da oficina / concessionária
  laborCost    Decimal         @default(0) @db.Decimal(12, 2) // Mão de obra
  partsCost    Decimal         @default(0) @db.Decimal(12, 2) // Soma das peças
  totalAmount  Decimal         @db.Decimal(12, 2)             // laborCost + partsCost (ou valor fechado)
  invoiceUrl   String?         // PDF/Foto da OS ou Nota Fiscal no Cloudflare R2
  notes        String?
  createdAt    DateTime        @default(now())
  updatedAt    DateTime        @updatedAt

  vehicle Vehicle           @relation(fields: [vehicleId], references: [id], onDelete: Cascade)
  user    User              @relation(fields: [userId], references: [id], onDelete: Cascade)
  items   MaintenanceItem[]

  @@index([vehicleId, date(sort: Desc)])
  @@index([vehicleId, odometerKm(sort: Desc)])
  @@index([userId])
  @@map("maintenance_records")
  @@schema("my-car-tracker")
}

model MaintenanceItem {
  id                  String    @id @default(uuid())
  maintenanceRecordId String
  scheduleId          String?   // Se este item cumpriu uma manutenção periódica programada
  name                String    // Ex.: "Óleo 5W30 Sintético (4L)", "Filtro de Cabine"
  brand               String?   // Ex.: Motul, Mann-Filter, Bosch
  partNumber          String?   // Código da peça (útil para compras futuras)
  quantity            Decimal   @default(1) @db.Decimal(10, 2)
  unitPrice           Decimal   @db.Decimal(12, 2)
  totalPrice          Decimal   @db.Decimal(12, 2)
  warrantyMonths      Int?      // Garantia da peça/serviço em meses (ex.: Bateria 24 meses)
  warrantyUntil       DateTime? // Calculado: record.date + warrantyMonths

  maintenanceRecord MaintenanceRecord    @relation(fields: [maintenanceRecordId], references: [id], onDelete: Cascade)
  schedule          MaintenanceSchedule? @relation(fields: [scheduleId], references: [id], onDelete: SetNull)

  @@index([maintenanceRecordId])
  @@index([scheduleId])
  @@map("maintenance_items")
  @@schema("my-car-tracker")
}

model MaintenanceSchedule {
  id                     String              @id @default(uuid())
  vehicleId              String
  userId                 String
  title                  String              // Ex.: "Troca de Óleo do Motor e Filtro"
  description            String?             // Especificação (ex.: "Usar 4L de 5W30 API SP")
  triggerRule            ScheduleTriggerRule @default(WHICHEVER_COMES_FIRST)
  // Intervalos de recorrência
  intervalMonths         Int?                // Ex.: 6 (a cada 6 meses) ou 12 (1 ano)
  intervalKm             Int?                // Ex.: 10000 (a cada 10.000 km)
  // Dados da última execução conhecida
  lastExecutedAt         DateTime?
  lastExecutedOdometerKm Int?
  // Próximo vencimento calculado pela entidade de domínio
  nextDueDate            DateTime?           // lastExecutedAt + intervalMonths
  nextDueOdometerKm      Int?                // lastExecutedOdometerKm + intervalKm
  // Configuração de antecedência do alerta
  alertDaysBefore        Int                 @default(30)  // Avisa faltando 30 dias
  alertKmBefore          Int                 @default(500) // Avisa faltando 500 km
  // Estado atual do alerta (evita disparos duplicados no Novu/n8n)
  alertStatus            ScheduleAlertStatus @default(ON_TRACK)
  lastNotifiedAt         DateTime?
  snoozedUntil           DateTime?           // Sem avisos até este dia (lembrete adiado)
  isActive               Boolean             @default(true)
  createdAt              DateTime            @default(now())
  updatedAt              DateTime            @updatedAt

  vehicle        Vehicle           @relation(fields: [vehicleId], references: [id], onDelete: Cascade)
  user           User              @relation(fields: [userId], references: [id], onDelete: Cascade)
  completedItems MaintenanceItem[]

  @@index([vehicleId, isActive])
  @@index([userId, alertStatus])
  @@map("maintenance_schedules")
  @@schema("my-car-tracker")
}

model MaintenanceTask {
  id           String                  @id @default(uuid())
  vehicleId    String
  userId       String
  title        String // Ex.: "Para-barro esquerdo", "Sensor de ré"
  priority     MaintenanceTaskPriority @default(NEXT_VISIT)
  targetYear   Int? // Ex.: 2026, 2027
  targetMonth  Int? // 1-12, usado junto com targetYear (mês/ano)
  // Tarefas periódicas (priority = RECURRING)
  intervalDays Int? // Repete a cada X dias (meses = 30 dias)
  lastDoneAt   DateTime? // Última vez que foi feito
  nextDueDate  DateTime? // lastDoneAt + intervalDays (ou primeiro vencimento)
  notes        String? // Ex.: "verificar"
  isCompleted  Boolean                 @default(false)
  completedAt  DateTime?
  createdAt    DateTime                @default(now())
  updatedAt    DateTime                @updatedAt

  vehicle Vehicle @relation(fields: [vehicleId], references: [id], onDelete: Cascade)
  user    User    @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([vehicleId, isCompleted, priority])
  @@index([userId])
  @@map("maintenance_tasks")
  @@schema("my-car-tracker")
}
```

---

## 5. Regras de Negócio e Motores de Domínio

### 5.1 Atualização Automática de Odômetro (`Vehicle.syncOdometer`)
- O usuário **não** precisa abrir o cadastro do carro toda vez para atualizar o km atual.
- Sempre que um **Abastecimento (`FuelLog`)**, **Manutenção (`MaintenanceRecord`)** ou **Despesa (`VehicleExpense`)** é registrado com `odometerKm > vehicle.currentOdometerKm`:
  1. A entidade `Vehicle` atualiza seu `currentOdometerKm`.
  2. Um evento de domínio (`vehicle.odometer-updated`) é emitido para reavaliar imediatamente se alguma manutenção preventiva (`MaintenanceSchedule`) entrou em estado `DUE_SOON` ou `OVERDUE` por quilometragem.

### 5.2 Motor de Manutenções Preventivas e Periódicas (Tempo × Km)
Cada `MaintenanceSchedule` opera como uma máquina de estados avaliada em dois momentos:
1. **Em tempo real**: quando o odômetro do carro sobe ou quando uma manutenção é registrada.
2. **Via Cron Job diário** (`evaluate-maintenance-schedules.cron.ts` às 08:00 `America/Sao_Paulo`): verifica a passagem do tempo em relação ao `nextDueDate`.

#### Regra de Cálculo de Vencimento (`domain/schedule-calculator.ts`)
- **Critério por Tempo** (quando `intervalMonths` está definido):
  - `nextDueDate = addMonths(lastExecutedAt, intervalMonths)`
  - `daysRemaining = differenceInCalendarDays(nextDueDate, today)`
  - Está **Vencido (`OVERDUE`)** se `daysRemaining < 0`.
  - Está **Próximo (`DUE_SOON`)** se `0 <= daysRemaining <= alertDaysBefore`.
- **Critério por Quilometragem** (quando `intervalKm` está definido):
  - `nextDueOdometerKm = lastExecutedOdometerKm + intervalKm`
  - `kmRemaining = nextDueOdometerKm - vehicle.currentOdometerKm`
  - Está **Vencido (`OVERDUE`)** se `kmRemaining <= 0`.
  - Está **Próximo (`DUE_SOON`)** se `0 < kmRemaining <= alertKmBefore`.
- **Consolidação (`WHICHEVER_COMES_FIRST`)**:
  - O status final do agendamento é o **mais crítico** entre Tempo e Km (`OVERDUE` > `DUE_SOON` > `ON_TRACK`).

#### Renovação Automática de Ciclo ao Registrar Manutenção
- No formulário de **Nova Manutenção (`MaintenanceRecord`)**, o usuário pode vincular itens executados aos agendamentos ativos do veículo (ex.: marcar o checkbox *"Cumpre o plano: Troca de Óleo e Filtro"*).
- Ao salvar a manutenção, o caso de uso atualiza automaticamente o `MaintenanceSchedule`:
  - `lastExecutedAt = maintenanceRecord.date`
  - `lastExecutedOdometerKm = maintenanceRecord.odometerKm`
  - Recalcula `nextDueDate` (+6 meses ou +1 ano) e `nextDueOdometerKm` (+10.000 km).
  - Reseta `alertStatus = ON_TRACK`.

#### Previsão de Data por Km
- O ritmo é a média de km por dia entre a primeira e a última leitura de km dos lançamentos dos últimos 180 dias (mínimo de 14 dias entre elas).
- `predictedDueDate` é o dia em que o carro deve atingir o `nextDueOdometerKm`. Só aparece quando vem antes do vencimento por tempo. É informativa: não muda o status nem gera alerta.

#### Lembrete Semanal e Adiamento
- Enquanto o plano estiver vencido, o aviso se repete a cada 7 dias.
- O usuário pode adiar o lembrete por 7 ou 30 dias (`snoozedUntil`). Registrar a execução ou o plano voltar a ficar em dia cancela o adiamento.

#### Templates Padrão ao Cadastrar um Veículo
Ao criar um novo carro, o usuário pode selecionar quais planos preventivos deseja ativar com 1 clique:
| Item Preventivo | Regra Padrão Sugerida | Intervalo Tempo | Intervalo Km |
|---|---|---|---|
| **Troca de Óleo e Filtro de Óleo** | `WHICHEVER_COMES_FIRST` | 6 ou 12 meses | 10.000 km |
| **Filtro de Ar do Motor e Cabine (Ar-condicionado)** | `WHICHEVER_COMES_FIRST` | 12 meses | 10.000 km |
| **Alinhamento, Balanceamento e Rodízio de Pneus** | `WHICHEVER_COMES_FIRST` | 6 meses | 10.000 km |
| **Fluido de Freio (DOT 4)** | `TIME_ONLY` | 24 meses | — |
| **Fluido de Arrefecimento (Aditivo Radiador)** | `WHICHEVER_COMES_FIRST` | 24 meses | 40.000 km |
| **Velas de Ignição / Correia / Óleo de Câmbio** | `WHICHEVER_COMES_FIRST` | 48 meses | 60.000 km |
| **Palhetas do Limpador de Para-brisa** | `TIME_ONLY` | 12 meses | — |

---

### 5.3 Motor de Consumo de Combustível (`domain/fuel-consumption.ts`)
- **Tanque Cheio (`isFullTank = true`)**:
  - Quando o usuário abastece completando o tanque (`isFullTank = true`) e o abastecimento imediatamente anterior também foi `isFullTank = true`:
    - `distanceDrivenKm = currentLog.odometerKm - previousLog.odometerKm`
    - `consumptionKmPerLiter = distanceDrivenKm / currentLog.liters`
    - `costPerKm = currentLog.totalCost / distanceDrivenKm`
- **Abastecimento Parcial (`isFullTank = false`)**:
  - Quando o usuário coloca apenas R$ 50,00 ou R$ 100,00 sem encher o tanque, o sistema registra o gasto normalmente, mas aguarda o próximo `isFullTank = true` somando os litros parciais intermediários para calcular a média real do período sem distorcer o `km/L`.
- **Estimativa pelo Ponteiro (sem tanque cheio)**:
  - Em cada abastecimento o usuário pode informar o nível do tanque depois de abastecer (`tankLevelPercent`; o tanque cheio vale 100%). Com a capacidade do tanque cadastrada no veículo:
    - `litrosGastos = nível no início + litros abastecidos no período - nível no fim`
    - `consumptionKmPerLiter = distanceDrivenKm / litrosGastos`, gravado com `isConsumptionEstimated = true`
  - Só fecha uma estimativa quando o gasto passa de 1/4 do tanque, porque o erro do ponteiro distorceria trechos curtos. Até lá, o período continua aberto e soma os próximos abastecimentos.
  - O cálculo exato entre dois tanques cheios tem prioridade. Nas médias, a estimativa de um trecho já incluído em um período exato não é somada de novo.
  - Estimativas com mais de um combustível no período entram na média geral, mas não no consumo por combustível nem na paridade do etanol. Veículos com abastecimento de GNV não têm estimativa.
- **Comparador Etanol vs. Gasolina**:
  - Com base no histórico real do próprio carro no sistema (ex.: o carro faz `8,2 km/L` no Etanol e `11,8 km/L` na Gasolina → paridade real do carro é `69,5%`, não os `70%` genéricos), o dashboard informa qual combustível tem o menor `R$/km` nos preços atuais.

### 5.4 Divisão de Combustível
- Um abastecimento pode registrar a ajuda recebida (`reimbursedAmount`) e quem ajudou (`sharedWith`). A ajuda não pode ser negativa nem maior que o `totalCost`.
- `netCost = totalCost - reimbursedAmount` é o que saiu do bolso do usuário.
- O `totalCost` continua sendo o valor cheio: gráficos, custo por km e TCO usam o valor bruto. O líquido aparece à parte (`netCost` no resumo de abastecimentos, `totalFuelReimbursed` e `netTotalCost` no analytics).

### 5.5 Tarefas de Oficina (`MaintenanceTask`)
Lista de lembretes, separada dos planos preventivos: não considera km e não gera alerta no Novu/n8n. Ao registrar ou editar uma manutenção, o usuário marca as pendências resolvidas: elas viram itens e recebem baixa na data do serviço (as periódicas renovam o ciclo).

| Tipo (`priority`) | Uso | Conclusão |
|---|---|---|
| `NEXT_VISIT` | Resolver na próxima ida à oficina | Marcada como concluída (`isCompleted`, `completedAt`) |
| `FUTURE` | Longo prazo e upgrades | Marcada como concluída |
| `RECURRING` | Repete a cada `intervalDays` (obrigatório; meses contam 30 dias) | Nunca fica concluída: "Feito" grava `lastDoneAt` e recalcula `nextDueDate = lastDoneAt + intervalDays` |

- `targetMonth` exige `targetYear`. Nas periódicas, os dois juntos definem o primeiro vencimento (dia 1º do mês); sem eles, o primeiro vencimento é a data de criação mais o intervalo.
- Ao marcar como feita, o usuário informa o dia (hoje por padrão).

### 5.6 Contas a Pagar
- Uma despesa com `isPaid = false` é uma conta a pagar, e a `date` é o vencimento. Sem informar, uma data futura fica a pagar.
- Um cron diário (08:00 `America/Sao_Paulo`) avisa a partir de 7 dias antes, no dia do vencimento e, depois dele, a cada 7 dias (workflow `expense-due` no Novu e webhook `expense-due` no n8n).
- Contas a pagar entram nos totais e no TCO pela data de vencimento, pagas ou não.

---

## 6. Arquitetura Backend (`apps/service` — NestJS 12)

Módulos DDD / Clean Architecture: `Either<Left, Right>` nos casos de uso, escopo por `userId` via `@CurrentUserId()` (de `@lib/auth/nest`) e conversão de erros com `toHttpException`. O `Either`, os erros base e o `toHttpException` são código deste repositório (`src/core` e `src/infra/http`), não vêm de lib:

```text
src/modules/
├── vehicles/          # CRUD de veículos, ativação/inativação, resumo do odômetro
├── fuel-logs/         # CRUD de abastecimentos, recálculo de consumo em cadeia e médias por combustível
├── expenses/          # CRUD de pedágios, estacionamento, IPVA, seguro, lavagens e multas
├── maintenances/      # CRUD de manutenções de oficina + itens trocados + upload de NF no R2 + garantias ativas + tarefas de oficina
├── schedules/         # CRUD de planos preventivos/periódicos, cálculo de vencimento e Cron Job de alertas
├── analytics/         # Dashboard TCO (Custo Total), evolução mensal por categoria, custo por km rodado
└── user/              # Perfil do usuário Better Auth e preferências de alerta
```

### Principais Endpoints da API

| Recurso | Rotas | Filtros (Query Params) |
|---|---|---|
| **Vehicles** | `POST /vehicles`, `GET /vehicles`, `GET/PATCH/DELETE /vehicles/:id` | `status` (`ACTIVE`\|`INACTIVE`) |
| **Fuel Logs** | `POST /fuel-logs`, `GET /fuel-logs`, `GET /fuel-logs/summary`, `PATCH/DELETE /fuel-logs/:id` | `vehicleId`, `fuelType`, `from`, `to`, `year`, `month` |
| **Expenses** | `POST /expenses`, `GET /expenses`, `PATCH/DELETE /expenses/:id` | `vehicleId`, `category` (`TOLL`, `IPVA`, etc.), `from`, `to`, `search`, `isPaid` |
| **Maintenances** | `POST /maintenances`, `GET /maintenances`, `GET/PATCH/DELETE /maintenances/:id`, `POST /maintenances/:id/upload-invoice` | `vehicleId`, `type` (`PREVENTIVE`\|`CORRECTIVE`), `year`, `search` |
| **Maintenance Tasks** | `GET/POST /maintenances/tasks`, `PATCH/DELETE /maintenances/tasks/:id` | `vehicleId`, `includeCompleted` |
| **Schedules** | `POST /schedules`, `POST /schedules/seed-defaults`, `GET /schedules`, `PATCH/DELETE /schedules/:id` | `vehicleId`, `alertStatus` (`OVERDUE`\|`DUE_SOON`\|`ON_TRACK`) |
| **Analytics** | `GET /analytics/overview`, `GET /analytics/monthly-costs` | `vehicleId`, `year`, `from`, `to` |

---

## 7. Arquitetura Frontend (`apps/web` — Next.js 16 Mobile-First)

Como o uso principal substitui o **Notes do iPhone** (muitas vezes dentro do carro, no posto de gasolina ou na fila do pedágio), a interface prioriza **lançamento rápido no mobile** e **visão analítica no notebook**.

### 7.1 Experiência Mobile-First (Quick Actions)
- **Botão Flutuante / Barra de Ação Rápida (`+ Novo Registro`)**:
  - Abre um `Sheet` inferior no mobile (ou `Dialog` no desktop) com 3 atalhos diretos:
    1. **Abastecimento**: Preenche automaticamente a data de hoje, o último combustível usado e sugere o odômetro mínimo (`>= currentOdometerKm`). Ao digitar `Litros` e `Preço/Litro`, calcula o `Total` automaticamente (ou vice-versa).
    2. **Pedágio / Despesa Rápida**: Permite lançar um pedágio ou estacionamento em menos de 10 segundos (com chips rápidos de descrição/valores recorrentes que você mais passa).
    3. **Manutenção / Oficina**: Formulário completo com lista dinâmica de peças, mão de obra e vínculo com os planos periódicos.

### 7.2 Organização de Telas e Features (`apps/web/src/features/`)

```text
src/features/
├── dashboard/         # Cards de resumo (Gasto no Mês, R$/km, Consumo Médio, Alertas de Manutenção Próximos, Tarefas de Oficina com Data) + Gráfico Mensal Empilhado + aba Análise e TCO
├── vehicles/          # Seletor do veículo ativo no Header + ficha técnica e odômetro atual
├── fuel-logs/         # Tabela/Lista de abastecimentos, evolução do preço do combustível e card Etanol vs Gasolina
├── expenses/          # Gestão de Pedágios, IPVA, Seguro, Estacionamento e Lavagens com filtros via nuqs
├── maintenances/      # Histórico de revisões, busca por peça trocada (ex.: "quando troquei a bateria?"), status de garantia, download da NF e card "Para fazer na oficina"
└── schedules/         # Painel de Manutenções Preventivas com barras de progresso duplas (Tempo restante e Km restante)
```

### 7.3 Painel Visual de Manutenções Preventivas (`/schedules`)
Para cada manutenção periódica (ex.: *Troca de Óleo — 6 meses ou 10.000 km*), o card exibe:
- **Badge de Status** (`@lib/ui/components/badge`):
  - `default` / `secondary`: Em dia (`ON_TRACK`)
  - `outline`: Próximo do vencimento (`DUE_SOON` — ex.: *"Faltam 18 dias ou 420 km"*)
  - `destructive`: Vencido (`OVERDUE` — ex.: *"Vencido há 12 dias"*)
- **Indicadores de Progresso**:
  - Barra de **Tempo**: `4 de 6 meses decorridos (Vence em 15/12/2026)`
  - Barra de **Quilometragem**: `7.200 de 10.000 km rodados (Vence aos 52.200 km)`
- **Ação Direta**: Botão *"Registrar Execução"* que já abre o modal de `MaintenanceRecord` pré-vinculado àquele agendamento.

---

## 8. Roteiro de Implementação (Roadmap)

### Fase 1: Fundação e Submódulos
1. ✅ Publicar o `packages/lib-my-car-tracker-db` no repositório `apps-home/lib-my-car-tracker-db` e registrá-lo como submódulo; publicar o repositório `apps-home/my-car-tracker`.
2. ✅ Criar o database `my_car_tracker_db` e o role `my_car_tracker` no cluster Neon (DEV) e na VM Oracle (PROD).
3. ✅ Rodar a primeira migration (`pnpm --filter @lib/my-car-tracker-db migrate`) e criar os recursos próprios da seção 3.5 (Redis, Novu, R2, n8n, Sentry e deploy).

### Fase 2: Core & Lançamentos do Dia a Dia (Substituição do iPhone Notes)
1. ✅ Módulo `vehicles` (cadastro do carro e sincronização automática de odômetro).
2. ✅ Módulo `fuel-logs` (registro de abastecimentos e cálculo automático de `km/L`).
3. ✅ Módulo `expenses` (registro rápido de pedágios, estacionamentos, IPVA e seguro).

### Fase 3: Oficina, Preventivas e Alertas
1. ✅ Módulo `schedules` (planos periódicos por tempo e km + seed de planos padrão).
2. ✅ Módulo `maintenances` (histórico de oficina, peças com garantia, anexo de NF no Cloudflare R2 e baixa automática no agendamento preventivo).
3. ✅ Cron Job diário + integração com **Novu** (In-App) e **n8n** para avisar quando uma revisão estiver próxima por tempo ou quilometragem.

### Fase 4: Migração do Histórico do Notes e Analytics
1. ✅ Tela de importação (`/import`) para colar as anotações históricas do **Notes do iPhone** e convertê-las em `FuelLog` (um por dia citado, sem km e litros) e `MaintenanceRecord` (valor zero), com prévia editável. Despesas avulsas da nota não são importadas.
2. ✅ Dashboard `analytics` com Custo Total de Propriedade (TCO), comparativo mensal por categoria e custo real por quilômetro rodado.

