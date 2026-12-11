import { ApiOkResponse } from '@nestjs/swagger';
import { Body, Controller, Get, Param, ParseIntPipe, Put } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { Auth } from '@/common/decorators/auth.decorator';
import { SetStockDto } from './dto/set-stock.dto';
import { StockResponseDto } from './dto/stock-response.dto';
import { StockService } from './stock.service';

@Controller('catalog/admin/products/:id/stock')
@Auth(UserRole.ADMIN)
export class StockController {
  constructor(private readonly stock: StockService) {}

  @ApiOkResponse({ type: StockResponseDto })
  @Get()
  async show(@Param('id', ParseIntPipe) id: number): Promise<StockResponseDto> {
    return StockResponseDto.from(await this.stock.get(id));
  }

  @ApiOkResponse({ type: StockResponseDto })
  @Put()
  async update(@Param('id', ParseIntPipe) id: number, @Body() dto: SetStockDto): Promise<StockResponseDto> {
    return StockResponseDto.from(await this.stock.set(id, dto.quantity));
  }
}
