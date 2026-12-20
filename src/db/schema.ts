import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
const date = (n: string) => timestamp(n, { withTimezone: true, mode: "date" });
export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: text("role").notNull().default("parent"),
  emailNotifications: boolean("email_notifications").notNull().default(false),
  createdAt: date("created_at").notNull().defaultNow(),
  updatedAt: date("updated_at").notNull().defaultNow(),
});
export const session = pgTable("session", {
  id: text("id").primaryKey(),
  token: text("token").notNull().unique(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  expiresAt: date("expires_at").notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  createdAt: date("created_at").notNull().defaultNow(),
  updatedAt: date("updated_at").notNull().defaultNow(),
});
export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: date("access_token_expires_at"),
  refreshTokenExpiresAt: date("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: date("created_at").notNull().defaultNow(),
  updatedAt: date("updated_at").notNull().defaultNow(),
});
export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: date("expires_at").notNull(),
  createdAt: date("created_at").defaultNow(),
  updatedAt: date("updated_at").defaultNow(),
});
export const household = pgTable("household", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  timezone: text("timezone").notNull().default("America/Toronto"),
  currency: text("currency").notNull().default("CAD"),
});
export const member = pgTable(
  "household_member",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
    householdId: text("household_id")
      .notNull()
      .references(() => household.id),
  },
  (t) => [uniqueIndex("member_unique").on(t.userId, t.householdId)],
);
export const child = pgTable("child", {
  id: text("id").primaryKey(),
  householdId: text("household_id")
    .notNull()
    .references(() => household.id),
  name: text("name").notNull(),
  age: integer("age").notNull(),
  startDate: text("start_date").notNull(),
  days: jsonb("days").$type<string[]>().notNull(),
  start: text("start").notNull(),
  end: text("end").notNull(),
  budget: integer("budget").notNull(),
  careType: text("care_type").notNull(),
  travel: text("travel").notNull().default(""),
});
export const provider = pgTable("provider", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  type: text("type").notNull(),
  area: text("area").notNull(),
});
export const application = pgTable(
  "application",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id")
      .notNull()
      .references(() => household.id),
    childId: text("child_id")
      .notNull()
      .references(() => child.id),
    providerId: text("provider_id")
      .notNull()
      .references(() => provider.id),
    applied: text("applied").notNull(),
    status: text("status").notNull(),
    position: integer("position"),
    confirmed: text("confirmed"),
    deposit: integer("deposit").notNull().default(0),
    depositStatus: text("deposit_status").notNull().default("Unpaid"),
    refundable: boolean("refundable").notNull().default(true),
    followUp: text("follow_up"),
    expected: text("expected"),
    notes: text("notes").notNull().default(""),
    archived: boolean("archived").notNull().default(false),
  },
  (t) => [index("application_household").on(t.householdId)],
);
export const offer = pgTable("offer", {
  id: text("id").primaryKey(),
  applicationId: text("application_id")
    .notNull()
    .references(() => application.id),
  startDate: text("start_date").notNull(),
  days: jsonb("days").$type<string[]>().notNull(),
  start: text("start").notNull(),
  end: text("end").notNull(),
  monthly: integer("monthly").notNull(),
  deadline: date("deadline").notNull(),
  status: text("status").notNull().default("Pending"),
  terms: text("terms").notNull().default(""),
  deposit: integer("deposit").notNull().default(0),
  fees: integer("fees").notNull().default(0),
  contact: text("contact").notNull().default(""),
});
export const history = pgTable("history", {
  id: text("id").primaryKey(),
  householdId: text("household_id")
    .notNull()
    .references(() => household.id),
  entity: text("entity").notNull(),
  action: text("action").notNull(),
  createdAt: date("created_at").notNull().defaultNow(),
});
export const circle = pgTable("circle", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  area: text("area").notNull(),
  ownerId: text("owner_id")
    .notNull()
    .references(() => household.id),
  rules: text("rules").notNull(),
});
export const circleMember = pgTable(
  "circle_member",
  {
    circleId: text("circle_id")
      .notNull()
      .references(() => circle.id),
    householdId: text("household_id")
      .notNull()
      .references(() => household.id),
  },
  (t) => [uniqueIndex("circle_member_unique").on(t.circleId, t.householdId)],
);
export const swap = pgTable("swap", {
  id: text("id").primaryKey(),
  circleId: text("circle_id")
    .notNull()
    .references(() => circle.id),
  householdId: text("household_id")
    .notNull()
    .references(() => household.id),
  start: date("start").notNull(),
  end: date("end").notNull(),
  children: integer("children").notNull(),
  area: text("area").notNull().default("Not specified"),
  requirements: text("requirements").notNull().default(""),
  expires: date("expires"),
  consent: boolean("consent").notNull().default(false),
  reason: text("reason").notNull(),
  status: text("status").notNull(),
  providerId: text("provider_id").references(() => household.id),
});
export const ledger = pgTable("ledger", {
  id: text("id").primaryKey(),
  householdId: text("household_id")
    .notNull()
    .references(() => household.id),
  units: integer("units").notNull(),
  reserved: integer("reserved").notNull().default(0),
  reference: text("reference").notNull().unique(),
  createdAt: date("created_at").notNull().defaultNow(),
});
export const staff = pgTable(
  "provider_staff",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
    providerId: text("provider_id")
      .notNull()
      .references(() => provider.id),
    role: text("role").notNull().default("Staff"),
  },
  (t) => [uniqueIndex("staff_unique").on(t.userId, t.providerId)],
);
export const availability = pgTable("availability", {
  id: text("id").primaryKey(),
  providerId: text("provider_id")
    .notNull()
    .references(() => provider.id),
  date: text("date").notNull(),
  days: jsonb("days").$type<string[]>().notNull(),
  capacity: integer("capacity").notNull(),
});
export const invitation = pgTable("invitation", {
  id: text("id").primaryKey(),
  circleId: text("circle_id")
    .notNull()
    .references(() => circle.id),
  token: text("token").notNull().unique(),
  expires: date("expires").notNull(),
  used: boolean("used").notNull().default(false),
});
export const proposal = pgTable(
  "proposal",
  {
    id: text("id").primaryKey(),
    swapId: text("swap_id")
      .notNull()
      .references(() => swap.id),
    householdId: text("household_id")
      .notNull()
      .references(() => household.id),
    status: text("status").notNull(),
    message: text("message").notNull(),
  },
  (t) => [uniqueIndex("proposal_unique").on(t.swapId, t.householdId)],
);
export const message = pgTable("message", {
  id: text("id").primaryKey(),
  swapId: text("swap_id")
    .notNull()
    .references(() => swap.id),
  householdId: text("household_id")
    .notNull()
    .references(() => household.id),
  body: text("body").notNull(),
  createdAt: date("created_at").notNull().defaultNow(),
});
export const report = pgTable("report", {
  id: text("id").primaryKey(),
  householdId: text("household_id")
    .notNull()
    .references(() => household.id),
  subject: text("subject").notNull(),
  detail: text("detail").notNull(),
  status: text("status").notNull().default("Open"),
  createdAt: date("created_at").notNull().defaultNow(),
});
export const notification = pgTable("notification", {
  id: text("id").primaryKey(),
  householdId: text("household_id")
    .notNull()
    .references(() => household.id),
  key: text("key").notNull().unique(),
  body: text("body").notNull(),
  read: boolean("read").notNull().default(false),
  createdAt: date("created_at").notNull().defaultNow(),
});
export const job = pgTable("reminder_job", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  householdId: text("household_id")
    .notNull()
    .references(() => household.id),
  body: text("body").notNull(),
  due: date("due").notNull(),
  attempts: integer("attempts").notNull().default(0),
  done: boolean("done").notNull().default(false),
});
export const arrangement = pgTable("arrangement", {
  id: text("id").primaryKey(),
  householdId: text("household_id")
    .notNull()
    .references(() => household.id),
  childId: text("child_id")
    .notNull()
    .references(() => child.id),
  providerId: text("provider_id")
    .notNull()
    .references(() => provider.id),
  startDate: text("start_date").notNull(),
  endDate: text("end_date"),
  days: jsonb("days").$type<string[]>().notNull(),
  start: text("start").notNull(),
  end: text("end").notNull(),
  timezone: text("timezone").notNull(),
});

export const response = pgTable("offer_response", {
  id: text("id").primaryKey(),
  offerId: text("offer_id")
    .notNull()
    .references(() => offer.id),
  decision: text("decision").notNull(),
  channel: text("channel").notNull(),
  createdAt: date("created_at").notNull().defaultNow(),
});
export const membershipRequest = pgTable(
  "membership_request",
  {
    id: text("id").primaryKey(),
    circleId: text("circle_id")
      .notNull()
      .references(() => circle.id),
    householdId: text("household_id")
      .notNull()
      .references(() => household.id),
    status: text("status").notNull(),
    createdAt: date("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("membership_request_unique").on(t.circleId, t.householdId),
  ],
);

export const emailDelivery = pgTable(
  "email_delivery",
  {
    id: text("id").primaryKey(),
    jobId: text("job_id")
      .notNull()
      .references(() => job.id),
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
    attempts: integer("attempts").notNull().default(0),
    sent: boolean("sent").notNull().default(false),
  },
  (t) => [uniqueIndex("email_delivery_unique").on(t.jobId, t.userId)],
);
export const rateBucket = pgTable("rate_bucket", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  expires: date("expires").notNull(),
});

export const dispute = pgTable("dispute", {
  id: text("id").primaryKey(),
  swapId: text("swap_id")
    .notNull()
    .unique()
    .references(() => swap.id),
  openedBy: text("opened_by")
    .notNull()
    .references(() => household.id),
  reason: text("reason").notNull(),
  status: text("status").notNull().default("Open"),
  resolution: text("resolution"),
  createdAt: date("created_at").notNull().defaultNow(),
});
export const document = pgTable("application_document", {
  id: text("id").primaryKey(),
  applicationId: text("application_id")
    .notNull()
    .references(() => application.id),
  name: text("name").notNull(),
  mime: text("mime").notNull(),
  content: text("content").notNull(),
  createdAt: date("created_at").notNull().defaultNow(),
});
export const contact = pgTable("application_contact", {
  id: text("id").primaryKey(),
  applicationId: text("application_id")
    .notNull()
    .references(() => application.id),
  note: text("note").notNull(),
  createdAt: date("created_at").notNull().defaultNow(),
});
export const auditLog = pgTable("audit_log", {
  id: text("id").primaryKey(),
  actorId: text("actor_id").notNull(),
  action: text("action").notNull(),
  target: text("target").notNull(),
  detail: text("detail").notNull(),
  createdAt: date("created_at").notNull().defaultNow(),
});
export const closure = pgTable(
  "provider_closure",
  {
    id: text("id").primaryKey(),
    providerId: text("provider_id")
      .notNull()
      .references(() => provider.id),
    date: text("date").notNull(),
  },
  (t) => [uniqueIndex("provider_closure_unique").on(t.providerId, t.date)],
);
