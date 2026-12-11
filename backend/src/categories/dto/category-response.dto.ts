import { AttributeOptionResponseDto } from '@/attributes/dto/attribute-response.dto';
import { AttributeType } from '@prisma/client';
import { ApiProperty } from '@nestjs/swagger';
import { Category } from '@prisma/client';
import { CategoryAttributeEntity, CategoryNode } from '../entities/category.entities';

export class CategoryResponseDto {
  @ApiProperty({ type: Number })
  id: number;
  @ApiProperty({ type: Number, nullable: true })
  parentId: number | null;
  @ApiProperty({ type: String })
  name: string;
  @ApiProperty({ type: String })
  slug: string;
  @ApiProperty({ type: Number })
  position: number;
  @ApiProperty({ type: () => CategoryResponseDto, isArray: true })
  children: CategoryResponseDto[];

  static from(category: Category | CategoryNode): CategoryResponseDto {
    const children = 'children' in category ? category.children.map((child) => CategoryResponseDto.from(child)) : [];
    return {
      id: category.id,
      parentId: category.parentId,
      name: category.name,
      slug: category.slug,
      position: category.position,
      children,
    };
  }
}

export class AttributeValueDto {
  @ApiProperty({ type: String })
  value: string;
  @ApiProperty({ type: Number })
  count: number;
}

export class AttributeValueCountDto {
  @ApiProperty({ type: String })
  code: string;
  @ApiProperty({ type: String })
  name: string;
  @ApiProperty({ type: () => AttributeValueDto, isArray: true })
  values: AttributeValueDto[];
}

export class CategoryAttributeResponseDto {
  @ApiProperty({ type: Number })
  attributeId: number;
  @ApiProperty({ type: String })
  code: string;
  @ApiProperty({ type: String })
  name: string;
  @ApiProperty({ enum: AttributeType })
  type: AttributeType;
  @ApiProperty({ type: () => AttributeOptionResponseDto, isArray: true })
  options: AttributeOptionResponseDto[];
  @ApiProperty({ type: Boolean })
  isRequired: boolean;
  @ApiProperty({ type: Number })
  position: number;

  static from(attribute: CategoryAttributeEntity): CategoryAttributeResponseDto {
    return {
      attributeId: attribute.attributeId,
      code: attribute.code,
      name: attribute.name,
      type: attribute.type,
      options: attribute.options,
      isRequired: attribute.isRequired,
      position: attribute.position,
    };
  }
}
