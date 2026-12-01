import type { Role } from "@/generated/prisma/enums";

/**
 * Fictional demonstration accounts (seeded by prisma/seed.ts). The `.example`
 * domain is reserved for documentation, so these addresses can never belong to anyone.
 */
export const DEMO_PASSWORD = "Demo@12345";

export interface DemoAccount {
  key: string;
  email: string;
  name: string;
  nameLocal: string;
  role: Role;
  designation: string;
}

export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  {
    key: "clerk",
    email: "clerk@rajasva.example",
    name: "Priya Sawant",
    nameLocal: "प्रिया सावंत",
    role: "CLERK",
    designation: "Tehsil Clerk",
  },
  {
    key: "clerk2",
    email: "clerk2@rajasva.example",
    name: "Rahul Pawar",
    nameLocal: "राहुल पवार",
    role: "CLERK",
    designation: "Tehsil Clerk",
  },
  {
    key: "reviewer",
    email: "karkun@rajasva.example",
    name: "Sunita Deshmukh",
    nameLocal: "सुनीता देशमुख",
    role: "REVIEWER",
    designation: "Awwal Karkun",
  },
  {
    key: "officer",
    email: "tahsildar@rajasva.example",
    name: "Anil Kulkarni",
    nameLocal: "अनिल कुलकर्णी",
    role: "APPROVING_OFFICER",
    designation: "Nayab Tahsildar",
  },
  {
    key: "admin",
    email: "admin@rajasva.example",
    name: "Meera Joshi",
    nameLocal: "मीरा जोशी",
    role: "ADMIN",
    designation: "Office Administrator",
  },
];
