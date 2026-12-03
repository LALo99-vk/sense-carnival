import { createServerFn } from "@tanstack/react-start";
import { isRegistrationClosed, photoUploadSchema, submissionSchema } from "./registration";
import { saveRegistration, uploadPhoto } from "./registration-store";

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
      // Last line of defence: the entry goes to the server log, so it can be
      // recovered by hand even if Google was unreachable.
      console.error("[registration] NOT SAVED", JSON.stringify(data), error);
      throw new Error(NOT_SAVED);
    }
  });
