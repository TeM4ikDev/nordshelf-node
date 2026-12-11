import { Attribute, AttributeOption, AttributeType } from '@prisma/client';

export type AttributeWithOptions = Attribute & { options: AttributeOption[] };

export interface NewAttribute {
  code: string;
  name: string;
  type: AttributeType;
  options: string[];
}
