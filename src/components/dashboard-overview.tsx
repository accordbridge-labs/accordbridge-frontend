"use client";

import { ArrowRight, Check } from "lucide-react";

export type JourneyStage =
  "agree" | "accept" | "fund" | "deliver" | "review" | "settle";

const stages: { id: JourneyStage; label: string; description: string }[] = [
  { id: "agree", label: "Agree", description: "Fix the scope and milestones." },
  {
    id: "accept",
    label: "Accept",
    description: "Both accept the same version.",
  },
  {
    id: "fund",
    label: "Fund",
    description: "Client funds the first milestone.",
  },
  {
    id: "deliver",
    label: "Deliver",
    description: "Freelancer submits the work.",
  },
  {
    id: "review",
    label: "Review",
    description: "Client approves or requests changes.",
  },
  { id: "settle", label: "Settle", description: "Release or mutual refund." },
];

function nextAction(role: string, stage: JourneyStage) {
  if (stage === "agree") {
    if (role === "client") {
      return "Create a project with your freelancer's account ID, then write the agreement and publish a version.";
    }
    if (role === "freelancer") {
      return "Share your account ID with the client. Once they publish an agreement, you can accept the same version.";
    }
    return "Share your account ID with your partner, then create a project together to agree on the work.";
  }
  if (stage === "accept") {
    return role === "client"
      ? "Accept the published version yourself and ask the freelancer to accept that same version."
      : "Read the published agreement and accept that exact version. Your acceptance does not move tokens.";
  }
  if (stage === "fund") {
    return role === "client"
      ? "Connect your Testnet wallet, obtain valueless ABUSD, and fund the first milestone. The freelancer must approve the terms first."
      : "Connect your Testnet wallet and approve the frozen terms. The client then funds the milestone.";
  }
  if (stage === "deliver") {
    return role === "client"
      ? "Wait for delivery notes and links. You will review the latest submission before release."
      : "Submit versioned delivery notes and HTTPS links so the client can review them.";
  }
  if (stage === "review") {
    return role === "client"
      ? "Review the submission. Approval here does not release tokens; release is a separate wallet action."
      : "Your submission is with the client. If they request changes, submit a new version.";
  }
  return role === "client"
    ? "Sign the release from your wallet, or agree with the freelancer on a refund. Verify the result on chain."
    : "Confirm the release or refund result on chain. The backend verifies balances before reporting settlement.";
}

export function DashboardOverview({
  name,
  role,
  stage,
}: {
  name: string;
  role: string;
  stage: JourneyStage;
}) {
  const currentIndex = stages.findIndex((item) => item.id === stage);
  return (
    <section className="panel overview-card" aria-label="Project journey">
      <div className="section-heading">
        <div>
          <span className="eyebrow">A CLEAR PATH FOR EVERY PROJECT</span>
          <h2 id="overview-title">
            From agreed scope to completed milestone.
          </h2>
        </div>
        <span className="badge warning">Testnet · no monetary value</span>
      </div>
      <p>
        Agree on the work together, then track each milestone through funding,
        delivery, review, and settlement.
      </p>
      <ol className="journey" aria-label="Project journey">
        {stages.map((item, index) => (
          <li
            key={item.id}
            className={
              index < currentIndex
                ? "done"
                : index === currentIndex
                  ? "current"
                  : "upcoming"
            }
          >
            <span className="journey-marker">
              {index < currentIndex ? <Check size={14} /> : index + 1}
            </span>
            <span>
              <strong>{item.label}</strong>
              <small>{item.description}</small>
            </span>
          </li>
        ))}
      </ol>
      <div className="overview-next">
        <div>
          <strong>
            {role === "partner"
              ? `${name}, start by connecting with your partner`
              : `${name}, your next step as the ${role}`}
          </strong>
          <p>{nextAction(role, stage)}</p>
        </div>
        <ArrowRight size={18} aria-hidden="true" />
      </div>
      <p className="small policy-note">
        Development prototype. ABUSD has no monetary value. Work approval does
        not release funds; verify the testnet transaction before treating a
        milestone as settled.
      </p>
    </section>
  );
}
