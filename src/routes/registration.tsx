import { createFileRoute } from "@tanstack/react-router";
import { AuctionCardForm } from "@/components/auction-card-form";
import { RegistrationClosed } from "@/components/registration-closed";
import { REGISTRATION_OPEN } from "@/lib/registration";

export const Route = createFileRoute("/registration")({
  // Was the home page until the carnival site took over. Closed: shows the thank-you screen.
  component: REGISTRATION_OPEN ? AuctionCardForm : RegistrationClosed,
});
