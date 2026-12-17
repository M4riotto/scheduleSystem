import { z } from "zod";

export const loginSchema = z.object({
  email: z.email("E-mail inválido").trim().toLowerCase(),
  password: z.string().min(1, "Informe a senha").max(128),
});

export const forgotSchema = z.object({
  email: z.email("E-mail inválido").trim().toLowerCase(),
});

export const resetSchema = z
  .object({
    password: z
      .string()
      .min(8, "Mínimo de 8 caracteres")
      .max(128)
      .regex(/[A-Za-z]/, "Use ao menos uma letra")
      .regex(/\d/, "Use ao menos um número"),
    confirm: z.string(),
  })
  .refine((data) => data.password === data.confirm, { message: "As senhas não conferem", path: ["confirm"] });
