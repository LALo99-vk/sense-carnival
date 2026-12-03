import { createFileRoute } from "@tanstack/react-router";
import { AuctionCardForm } from "@/components/auction-card-form";

export const Route = createFileRoute("/")({
  component: AuctionCardForm,
});
