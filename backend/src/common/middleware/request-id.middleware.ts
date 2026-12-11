import { randomUUID } from 'node:crypto';
import { NextFunction, Request, Response } from 'express';

export const REQUEST_ID_HEADER = 'x-request-id';
const MAX_REQUEST_ID_LENGTH = 100;

export interface RequestWithId extends Request {
  requestId: string;
}

export const requestId = (request: Request, response: Response, next: NextFunction): void => {
  const incoming = request.header(REQUEST_ID_HEADER);
  const id = incoming && incoming.length <= MAX_REQUEST_ID_LENGTH ? incoming : randomUUID();
  (request as RequestWithId).requestId = id;
  response.setHeader(REQUEST_ID_HEADER, id);
  next();
};
