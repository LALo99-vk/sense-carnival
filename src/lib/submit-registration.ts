import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { cardImagesSchema, cardPhotoSchema, isRegistrationClosed, photoUploadSchema, submissionSchema } from "./registration";
import { ALREADY_REGISTERED, photoForCard, playersWithoutCards, saveCardImages, saveRegistration, uploadPhoto } from "./registration-store";

declare const process: { env: Record<string, string | undefined> };

export const REGISTRATION_CLOSED = "REGISTRATION_CLOSED";
export const NOT_SAVED = "NOT_SAVED";

export const PHOTO_NOT_SAVED = "PHOTO_NOT_SAVED";

/** Uploads the player's photo to Drive in the background while they finish the form. */
export const uploadRegistrationPhoto = createServerFn({ method: "POST" })
  .validator((input: unknown) => photoUploadSchema.parse(input))
  .handler(async ({ data }) => {
    if (isRegistrationClosed()) throw new Error(REGISTRATION_CLOSED);
    try {
      return await uploadPhoto(data.photo);
    } catch (error) {
      console.error("[registration] PHOTO NOT SAVED", error);
      throw new Error(PHOTO_NOT_SAVED);
    }
  });

/** Validates again on the server, then resolves only once Drive and the sheet have confirmed the save. */
export const submitRegistration = createServerFn({ method: "POST" })
  .validator((input: unknown) => submissionSchema.parse(input))
  .handler(async ({ data }) => {
    if (isRegistrationClosed()) throw new Error(REGISTRATION_CLOSED);
    try {
      return await saveRegistration(data);
    } catch (error) {
      if (error instanceof Error && error.message === ALREADY_REGISTERED) throw new Error(ALREADY_REGISTERED);
      // Last line of defence: the entry goes to the server log, so it can be
      // recovered by hand even if Google was unreachable.
      console.error("[registration] NOT SAVED", JSON.stringify(data), error);
      throw new Error(NOT_SAVED);
    }
  });

/** Saves the finished card and TV slide to Drive. Only accepted for the player's latest submission. */
export const saveRegistrationCards = createServerFn({ method: "POST" })
  .validator((input: unknown) => cardImagesSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      return await saveCardImages(data);
    } catch (error) {
      console.error("[registration] CARD NOT SAVED", data.phone, data.reference, error);
      throw new Error("CARD_NOT_SAVED");
    }
  });

/** The photo already on file, for a re-submission that didn't include a new one. */
export const fetchCardPhoto = createServerFn({ method: "POST" })
  .validator((input: unknown) => cardPhotoSchema.parse(input))
  .handler(async ({ data }) => photoForCard(data.phone, data.reference));

/** Organisers' catch-up page: players whose card images are missing. Needs CARDS_ADMIN_KEY. */
export const listPlayersWithoutCards = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ key: z.string().min(1).max(200) }).parse(input))
  .handler(async ({ data }) => {
    const expected = process.env["CARDS_ADMIN_KEY"]?.trim();
    if (!expected || data.key !== expected) throw new Error("NOT_ALLOWED");
    return playersWithoutCards();
  });
