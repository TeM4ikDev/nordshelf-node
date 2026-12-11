import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { Auth } from '@/common/decorators/auth.decorator';
import { AttributesService } from './attributes.service';
import { AttributeResponseDto } from './dto/attribute-response.dto';
import { CreateAttributeDto } from './dto/create-attribute.dto';
import { UpdateAttributeDto } from './dto/update-attribute.dto';

@Controller('catalog/admin/attributes')
@Auth(UserRole.ADMIN)
export class AdminAttributesController {
  constructor(private readonly attributes: AttributesService) {}

  @ApiOkResponse({ type: AttributeResponseDto, isArray: true })
  @Get()
  async list(): Promise<AttributeResponseDto[]> {
    const rows = await this.attributes.list();
    return rows.map((row) => AttributeResponseDto.from(row));
  }

  @ApiCreatedResponse({ type: AttributeResponseDto })
  @Post()
  async create(@Body() dto: CreateAttributeDto): Promise<AttributeResponseDto> {
    const created = await this.attributes.create({ code: dto.code, name: dto.name, type: dto.type, options: dto.options ?? [] });
    return AttributeResponseDto.from(created);
  }

  @ApiOkResponse({ type: AttributeResponseDto })
  @Patch(':id')
  async rename(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateAttributeDto): Promise<AttributeResponseDto> {
    return AttributeResponseDto.from(await this.attributes.rename(id, dto.name));
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    await this.attributes.delete(id);
  }
}
