type AnyFunction = (...args: never[]) => unknown;

type Last<T extends readonly AnyFunction[]> = T extends readonly [
    ...(readonly AnyFunction[]),
    infer L extends AnyFunction,
]
    ? L
    : never;

export function computeCombined<const T extends readonly AnyFunction[]>(
    fns: T
): ReturnType<Last<T>> | undefined {
    let args: unknown = [];

    // eslint-disable-next-line no-restricted-syntax
    for (const func of fns) {
        if (args === undefined) {
            return undefined;
        }

        if (Object.prototype.toString.call(args) !== "[object Array]") {
            args = [args];
        }

        args = (func as (...fnArgs: unknown[]) => unknown)(
            ...(args as unknown[])
        );
    }

    return args as ReturnType<Last<T>> | undefined;
}
