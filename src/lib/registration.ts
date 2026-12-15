import { z } from "zod";

// Opened and closed by hand: set to false when the organisers say registration is over.
export const REGISTRATION_OPEN = false;

export const SPORTS = [
  { key: "badminton", label: "Badminton", tone: "yellow" },
  { key: "tableTennis", label: "Table tennis", tone: "orange" },
  { key: "pickleball", label: "Pickleball", tone: "green" },
  { key: "cricket", label: "Cricket", tone: "purple" },
] as const;
export type SportKey = (typeof SPORTS)[number]["key"];

export const RATINGS = ["1", "2", "3", "4", "5", "NA"] as const;
export const CRICKET_ROLES = ["Batsman", "Bowler", "All-rounder", "Wicket-keeper", "NA"] as const;

export const GENDERS = ["Male", "Female"] as const;
export const JERSEY_SIZES = ["XS", "S", "M", "L", "XL", "XXL", "3XL"] as const;
/** Only Sense HQ staff can register. */
export const EMAIL_DOMAIN = "sensehq.com";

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
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Please enter your email ID.")
    .email("That email doesn't look right.")
    .max(200)
    .refine((v) => v.endsWith(`@${EMAIL_DOMAIN}`), `Please use your Sense HQ email (ending @${EMAIL_DOMAIN}).`),
  gender: z.enum(GENDERS, { errorMap: () => ({ message: "Please pick your gender." }) }),
  jerseySize: z.enum(JERSEY_SIZES, { errorMap: () => ({ message: "Please pick your jersey size." }) }),
  badminton: rating("badminton"),
  tableTennis: rating("table tennis"),
  pickleball: rating("pickleball"),
  cricket: rating("cricket"),
  cricketRole: z.enum(CRICKET_ROLES, { errorMap: () => ({ message: "Pick your cricket role, or NA." }) }),
  funFact: z.string().trim().min(3, "Add a fun fact for your card.").max(FUN_FACT_MAX, `Keep it under ${FUN_FACT_MAX} characters.`),
  // Optional: a player without a photo can register now and add one later by submitting again with the same phone.
  photo: z
    .string()
    .max(PHOTO_MAX_CHARS, "That photo is too large.")
    .regex(/^(data:image\/jpeg;base64,[A-Za-z0-9+/=]+)?$/, "Couldn't read that photo. Try a JPG or PNG."),
});

/** What the photo upload endpoint accepts: the resized JPEG, uploaded as soon as the player picks it. */
export const photoUploadSchema = z.object({ photo: registrationSchema.shape.photo.pipe(z.string().min(1, "Please add a photo.")) });

/** What the submit endpoint accepts: the card details plus the id of the photo already in Drive. */
export const submissionSchema = registrationSchema.omit({ photo: true }).extend({
  /** Empty when no photo was added: a returning player keeps the photo already on file. */
  photoId: z.string().regex(/^([A-Za-z0-9_-]{10,100})?$/, "Please add the photo again."),
});

export type RegistrationInput = z.input<typeof registrationSchema>;
export type RegistrationData = z.infer<typeof registrationSchema>;
export type SubmissionData = z.infer<typeof submissionSchema>;
export const isRegistrationClosed = () => !REGISTRATION_OPEN;

/** Card PNG and 4K TV slide JPEG, rendered in the player's browser after a successful submit. */
export const CARD_IMAGE_MAX_CHARS = 16_000_000;
export const cardImagesSchema = z.object({
  phone: z.string().regex(/^[6-9]\d{9}$/),
  /** The reference returned by the submit: proves this browser made the latest submission for this phone. */
  reference: z.string().regex(/^SNS-\d{4}-[A-Z0-9]{4}$/),
  card: z.string().max(CARD_IMAGE_MAX_CHARS).regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/),
  tv: z.string().max(CARD_IMAGE_MAX_CHARS).regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/),
});
export type CardImagesData = z.infer<typeof cardImagesSchema>;
export const cardPhotoSchema = cardImagesSchema.pick({ phone: true, reference: true });
