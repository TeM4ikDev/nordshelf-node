import { AttributeType, Category } from '@prisma/client';

export interface CategoryNode extends Category {
  children: CategoryNode[];
}

export interface CategoryAttributeEntity {
  attributeId: number;
  code: string;
  name: string;
  type: AttributeType;
  options: { id: number; value: string }[];
  isRequired: boolean;
  position: number;
}

export interface AttributeValueCount {
  code: string;
  name: string;
  values: { value: string; count: number }[];
}
