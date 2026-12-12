import prisma from "../../db/prisma.js";
import { newId } from "../../utils/ids.js";
import { hashPhone, maskPhone } from "../../utils/phone.js";
import { encryptJson } from "../../utils/secrets.js";

/** Finds the customer with this phone at this business, or adds them. Fills in a missing name or email. */
export async function findOrAddCustomer({ merchantId, mode, phone, name, email }) {
  const phoneHash = hashPhone(merchantId, phone);
  const existing = await prisma.customer.findFirst({ where: { merchantId, mode, phoneHash } });

  if (!existing) {
    return prisma.customer.create({
      data: { id: newId("cus"), merchantId, mode, name: name ?? null, email: email ?? null, phoneMasked: maskPhone(phone), phoneEnc: encryptJson({ phone }), phoneHash },
    });
  }
  if ((name && !existing.name) || (email && !existing.email)) {
    return prisma.customer.update({ where: { id: existing.id }, data: { name: existing.name ?? name, email: existing.email ?? email } });
  }
  return existing;
}
