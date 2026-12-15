import { createFileRoute } from "@tanstack/react-router";
import { AuctionCardForm } from "@/components/auction-card-form";
import { RegistrationClosed } from "@/components/registration-closed";
import { REGISTRATION_OPEN } from "@/lib/registration";

export const Route = createFileRoute("/")({
  // Once registration is over, the home page is the thank-you screen that leads to the auction page.
  component: REGISTRATION_OPEN ? AuctionCardForm : RegistrationClosed,
});
