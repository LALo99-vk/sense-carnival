import { z } from "zod";

// Opened and closed by hand: set to false when the organisers say registration is over.
export const REGISTRATION_OPEN = true;

export const SPORTS = [
  { key: "badminton", label: "Badminton", tone: "yellow" },
  { key: "tableTennis", label: "Table tennis", tone: "orange" },
  { key: "pickleball", label: "Pickleball", tone: "green" },
  { key: "cricket", label: "Cricket", tone: "purple" },
] as const;
export type SportKey = (typeof SPORTS)[number]["key"];

export const RATINGS = ["1", "2", "3", "4", "5", "NA"] as const;
export const CRICKET_ROLES = ["Batsman", "Bowler", "All-rounder", "Wicket-keeper", "NA"] as const;

export const FUN_FACT_MAX = 140;
/** The browser resizes photos to about 1400px JPEG, a few hundred KB. This is the hard cap. */
export const PHOTO_MAX_CHARS = 4_000_000;

const rating = (sport: string) => z.enum(RATINGS, { errorMap: () => ({ message: `Rate yourself in ${sport}, or pick NA.` }) });

export const registrationSchema = z.object({
  fullName: z.string().trim().min(2, "Please enter your full name.").max(80, "Please use 80 characters or fewer."),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, "").replace(/^(\+91|0)/, ""))
    .pipe(z.string().regex(/^[6-9]\d{9}$/, "Please enter a 10-digit mobile number.")),
  email: z.string().trim().min(1, "Please enter your email ID.").email("That email doesn't look right.").max(200),
  badminton: rating("badminton"),
  tableTennis: rating("table tennis"),
  pickleball: rating("pickleball"),
  cricket: rating("cricket"),
  cricketRole: z.enum(CRICKET_ROLES, { errorMap: () => ({ message: "Pick your cricket role, or NA." }) }),
  funFact: z.string().trim().min(3, "Add a fun fact for your card.").max(FUN_FACT_MAX, `Keep it under ${FUN_FACT_MAX} characters.`),
  photo: z
    .string()
    .min(1, "Please add a photo.")
    .max(PHOTO_MAX_CHARS, "That photo is too large.")
    .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/, "Please add a photo."),
});

/** What the photo upload endpoint accepts: the resized JPEG, uploaded as soon as the player picks it. */
export const photoUploadSchema = registrationSchema.pick({ photo: true });

/** What the submit endpoint accepts: the card details plus the id of the photo already in Drive. */
export const submissionSchema = registrationSchema.omit({ photo: true }).extend({
  photoId: z.string().regex(/^[A-Za-z0-9_-]{10,100}$/, "Please add a photo."),
});

export type RegistrationInput = z.input<typeof registrationSchema>;
export type RegistrationData = z.infer<typeof registrationSchema>;
export type SubmissionData = z.infer<typeof submissionSchema>;
export const isRegistrationClosed = () => !REGISTRATION_OPEN;
