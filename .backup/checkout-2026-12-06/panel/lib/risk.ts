export const FLAGS: Record<string, { label: string; hint: string }> = {
  velocity_same_phone: { label: "Many payments, same phone", hint: "5 or more payments from one phone number within 10 minutes" },
  unusual_amount: { label: "Unusual amount", hint: "More than 5× this business's 30-day average payment" },
};
