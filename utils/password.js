import bcrypt from "bcryptjs";
import { env } from "../config/env.js";

export const hashPassword = (plain) => bcrypt.hash(plain, env.bcryptRounds);

// When an email is unknown we still spend the same time hashing, so response
// time does not reveal whether the account exists.
let dummyHash;
export async function burnPasswordCheck(plain) {
  dummyHash ??= await bcrypt.hash("not-a-real-password", env.bcryptRounds);
  await bcrypt.compare(plain, dummyHash);
  return false;
}
